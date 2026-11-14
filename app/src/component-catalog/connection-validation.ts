import type { ComponentPort, ConnectionContext, ConnectionDiagnostic } from './types'
import { CONNECTION_INTERFACES } from './catalog'

/** Checks declared port interfaces only. It does not certify operational or physical safety. */
export function validatePortConnection(sourcePort: ComponentPort, targetPort: ComponentPort, context: ConnectionContext = {}): ConnectionDiagnostic {
  if (sourcePort.domain !== targetPort.domain || sourcePort.interfaceId !== targetPort.interfaceId) {
    if (context.converter) return { status: context.converter.reviewed ? 'conditional' : 'not_evaluable', code: context.converter.reviewed ? 'EXPLICIT_CONVERTER' : 'CONVERTER_UNREVIEWED', explanation: 'Los dominios o interfaces difieren; existe una referencia a conversor que requiere revisión.', violations: [], warnings: ['La topología no valida el comportamiento del conversor.'] }
    return { status: 'invalid', code: 'INTERFACE_MISMATCH', explanation: 'Los puertos declaran dominios o interfaces incompatibles.', violations: ['domain/interface mismatch'], warnings: [] }
  }
  const interfaceDefinition = CONNECTION_INTERFACES.find((item) => item.id === sourcePort.interfaceId)
  if (!interfaceDefinition) return { status: 'not_evaluable', code: 'UNKNOWN_INTERFACE', explanation: 'La interfaz no pertenece al registro conocido; requiere definición y revisión.', violations: [], warnings: [] }
  if (sourcePort.domain !== interfaceDefinition.domain) return { status: 'invalid', code: 'INTERFACE_DOMAIN_MISMATCH', explanation: 'El dominio del puerto contradice el dominio declarado por su interfaz.', violations: ['port domain differs from interface registry'], warnings: [] }
  const supplied = (port: ComponentPort, parameters: Record<string, unknown> | undefined) => interfaceDefinition.requiredProperties.every((name) => port.constraints[name] != null || parameters?.[name] != null)
  if (!supplied(sourcePort, context.sourceParameters) || !supplied(targetPort, context.targetParameters)) return { status: 'not_evaluable', code: 'REQUIRED_INTERFACE_DATA_MISSING', explanation: 'Faltan propiedades requeridas por la interfaz para evaluar compatibilidad.', violations: [], warnings: [`Requeridas: ${interfaceDefinition.requiredProperties.join(', ')}`] }
  const missing = [sourcePort, targetPort].some((port) => port.validation === 'unknown' || port.validation === 'not_validated' || port.validation === 'draft')
  const status = missing ? 'not_evaluable' : 'valid'
  return { status, code: missing ? 'DECLARATION_UNVALIDATED' : 'DECLARED_INTERFACE_MATCH', explanation: missing ? 'La interfaz coincide, pero su definición aún no está revisada.' : 'Las interfaces declaradas coinciden; esto no valida la seguridad física.', violations: [], warnings: ['No se evalúan parámetros operacionales ni seguridad física.'] }
}
