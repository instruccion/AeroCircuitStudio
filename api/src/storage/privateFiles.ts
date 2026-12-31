import { createHash, randomUUID } from 'node:crypto'
import { lstat, mkdir, open, readFile, realpath } from 'node:fs/promises'
import { basename, join, relative, resolve, sep } from 'node:path'

export type PrivateFileKind = 'component-export' | 'project-export' | 'reference-document' | 'backup-artifact'

export interface PrivateFileRoots { dataRoot: string | null; backupRoot: string | null; databaseName: string; databasePort: number }
export interface PrivateFileInput { kind: PrivateFileKind; sourceId: string; fileName: string; mediaType: string; contentBase64: string }
export interface PrivateFileManifest {
  schemaVersion: 1
  storageId: string
  kind: PrivateFileKind
  source: { application: 'AeroCircuit Studio API'; database: string; port: number; sourceId: string }
  originalFileName: string
  mediaType: string
  relativeFile: string
  createdAt: string
  byteLength: number
  sha256: string
}

const types: Record<string, { extension: string; root: 'data' | 'backup' }> = {
  'application/json': { extension: 'json', root: 'data' },
  'application/pdf': { extension: 'pdf', root: 'data' },
  'image/png': { extension: 'png', root: 'data' },
  'image/jpeg': { extension: 'jpg', root: 'data' },
  'text/plain': { extension: 'txt', root: 'data' },
  'application/zip': { extension: 'zip', root: 'backup' },
  'application/octet-stream': { extension: 'bin', root: 'backup' },
}
const maxBytes = 20 * 1024 * 1024
const safeSourceId = /^[A-Za-z0-9][A-Za-z0-9._:@-]{0,190}$/
const safeName = (value: string) => basename(value.replace(/[\\/]/g, '_')).replace(/[^A-Za-z0-9._ -]/g, '_').slice(0, 120) || 'archivo'
function mediaTypeAllowed(kind: PrivateFileKind, mediaType: string): boolean {
  if (kind === 'component-export' || kind === 'project-export') return mediaType === 'application/json'
  if (kind === 'reference-document') return ['application/pdf', 'image/png', 'image/jpeg', 'text/plain'].includes(mediaType)
  return kind === 'backup-artifact' && ['application/zip', 'application/octet-stream'].includes(mediaType)
}

function assertRoot(root: string | null, kind: PrivateFileKind): string {
  if (!root) throw Object.assign(new Error(kind === 'backup-artifact' ? 'AEROCIRCUIT_BACKUP_ROOT no está configurado.' : 'AEROCIRCUIT_DATA_ROOT no está configurado.'), { code: 'PRIVATE_STORAGE_UNCONFIGURED' })
  return root
}

function safeStorageId(value: string): boolean { return /^\d{4}-\d{2}-\d{2}\/[0-9a-f-]{36}$/.test(value) }

export class PrivateFileStore {
  constructor(private readonly roots: PrivateFileRoots) {}

  async put(input: PrivateFileInput): Promise<PrivateFileManifest> {
    const kindType = types[input.mediaType]
    if (!kindType || !mediaTypeAllowed(input.kind, input.mediaType) || (input.kind === 'backup-artifact') !== (kindType.root === 'backup')) throw Object.assign(new Error('Tipo de archivo no permitido para esta categoría.'), { code: 'PRIVATE_FILE_TYPE' })
    if (!safeSourceId.test(input.sourceId)) throw Object.assign(new Error('La referencia de origen no es válida.'), { code: 'PRIVATE_FILE_SOURCE' })
    const root = assertRoot(kindType.root === 'backup' ? this.roots.backupRoot : this.roots.dataRoot, input.kind)
    if (!/^(component-export|project-export|reference-document|backup-artifact)$/.test(input.kind)) throw new Error('Categoría privada no permitida.')
    if (!/^[^\\/\x00-\x1f\x7f]{1,180}$/u.test(input.fileName)) throw Object.assign(new Error('El nombre de archivo no es válido.'), { code: 'PRIVATE_FILE_NAME' })
    if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(input.contentBase64)) throw Object.assign(new Error('El contenido no está en base64 válido.'), { code: 'PRIVATE_FILE_ENCODING' })
    const bytes = Buffer.from(input.contentBase64, 'base64')
    if (bytes.length === 0 || bytes.length > maxBytes || bytes.toString('base64') !== input.contentBase64) throw Object.assign(new Error('El tamaño o codificación del archivo no es válido.'), { code: 'PRIVATE_FILE_SIZE' })

    const createdAt = new Date()
    const date = createdAt.toISOString().slice(0, 10)
    const uuid = randomUUID()
    const relativeDirectory = join(date, uuid)
    const directory = join(root, input.kind, relativeDirectory)
    const actualRoot = await realpath(root).catch(() => null)
    if (!actualRoot || actualRoot.toLowerCase() !== resolve(root).toLowerCase()) throw Object.assign(new Error('La raíz privada debe existir y no puede ser un enlace a otro destino.'), { code: 'PRIVATE_STORAGE_ROOT' })
    await mkdir(directory, { recursive: true })
    const actualDirectory = await realpath(directory)
    if (actualDirectory.toLowerCase() !== resolve(directory).toLowerCase()) throw Object.assign(new Error('El directorio privado no puede redirigirse mediante enlaces.'), { code: 'PRIVATE_STORAGE_ROOT' })
    const fileName = `payload.${kindType.extension}`
    const relativeFile = join(input.kind, relativeDirectory, fileName)
    const target = join(directory, fileName)
    const sha256 = createHash('sha256').update(bytes).digest('hex')
    const manifest: PrivateFileManifest = {
      schemaVersion: 1,
      storageId: `${date}/${uuid}`,
      kind: input.kind,
      source: { application: 'AeroCircuit Studio API', database: this.roots.databaseName, port: this.roots.databasePort, sourceId: input.sourceId },
      originalFileName: safeName(input.fileName),
      mediaType: input.mediaType,
      relativeFile,
      createdAt: createdAt.toISOString(),
      byteLength: bytes.length,
      sha256,
    }
    const artifact = await open(target, 'wx', 0o600)
    await artifact.writeFile(bytes)
    await artifact.sync()
    await artifact.close()
    const manifestHandle = await open(join(directory, 'manifest.json'), 'wx', 0o600)
    await manifestHandle.writeFile(JSON.stringify(manifest, null, 2), 'utf8')
    await manifestHandle.sync()
    await manifestHandle.close()
    return manifest
  }

  async get(kind: PrivateFileKind, storageId: string): Promise<{ manifest: PrivateFileManifest; content: Buffer }> {
    if (!safeStorageId(storageId)) throw Object.assign(new Error('Identificador de almacenamiento no válido.'), { code: 'PRIVATE_FILE_NOT_FOUND' })
    const kindType = kind === 'backup-artifact' ? types['application/zip']! : types['application/json']!
    const root = assertRoot(kindType.root === 'backup' ? this.roots.backupRoot : this.roots.dataRoot, kind)
    const directory = resolve(root, kind, ...storageId.split('/'))
    const relation = relative(resolve(root), directory)
    if (relation.startsWith('..') || resolve(root) === directory) throw Object.assign(new Error('Ruta privada no válida.'), { code: 'PRIVATE_FILE_NOT_FOUND' })
    const actualDirectory = await realpath(directory).catch(() => null)
    if (!actualDirectory || actualDirectory.toLowerCase() !== directory.toLowerCase()) throw Object.assign(new Error('Directorio privado no válido.'), { code: 'PRIVATE_FILE_NOT_FOUND' })
    const manifestPath = join(directory, 'manifest.json')
    const manifestStat = await lstat(manifestPath)
    const manifestRealPath = await realpath(manifestPath)
    if (!manifestStat.isFile() || manifestStat.isSymbolicLink() || manifestRealPath.toLowerCase() !== manifestPath.toLowerCase()) throw Object.assign(new Error('Manifiesto privado no válido.'), { code: 'PRIVATE_FILE_NOT_FOUND' })
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as PrivateFileManifest
    if (manifest.kind !== kind || manifest.storageId !== storageId) throw Object.assign(new Error('Manifiesto no coincide con el recurso solicitado.'), { code: 'PRIVATE_FILE_NOT_FOUND' })
    const fileType = types[manifest.mediaType]
    if (!fileType || !mediaTypeAllowed(kind, manifest.mediaType) || (kind === 'backup-artifact') !== (fileType.root === 'backup')) throw Object.assign(new Error('Tipo del manifiesto no permitido.'), { code: 'PRIVATE_FILE_INTEGRITY' })
    const expectedRelativeFile = join(kind, ...storageId.split('/'), `payload.${fileType.extension}`)
    if (manifest.relativeFile !== expectedRelativeFile) throw Object.assign(new Error('Ruta del manifiesto no coincide con el identificador.'), { code: 'PRIVATE_FILE_INTEGRITY' })
    const actualPath = resolve(root, expectedRelativeFile)
    const expectedParent = resolve(directory)
    if (!actualPath.startsWith(`${expectedParent}${sep}`)) throw Object.assign(new Error('La ruta del manifiesto no es válida.'), { code: 'PRIVATE_FILE_NOT_FOUND' })
    const payloadStat = await lstat(actualPath)
    const payloadRealPath = await realpath(actualPath).catch(() => null)
    if (!payloadStat.isFile() || payloadStat.isSymbolicLink() || !payloadRealPath || payloadRealPath.toLowerCase() !== actualPath.toLowerCase()) throw Object.assign(new Error('El archivo privado no puede ser enlace ni salir de su directorio.'), { code: 'PRIVATE_FILE_NOT_FOUND' })
    const content = await readFile(actualPath)
    const checksum = createHash('sha256').update(content).digest('hex')
    if (content.length !== manifest.byteLength || checksum !== manifest.sha256) throw Object.assign(new Error('La integridad SHA-256 del archivo no coincide con el manifiesto.'), { code: 'PRIVATE_FILE_INTEGRITY' })
    return { manifest, content }
  }
}
