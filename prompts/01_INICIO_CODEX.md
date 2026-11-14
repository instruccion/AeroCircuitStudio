# Primera instrucción para pegar en Codex (Visual Studio Code)

Trabaja como arquitecto senior de software CAD y de simulación de sistemas aeronáuticos. Vamos a crear AeroCircuit Studio local en Windows. Antes de editar, lee `AGENTS.md` y `docs/ARQUITECTURA.md` y revisa el repositorio.

La experiencia CAD debe ser semejante a Microsoft Visio: biblioteca de símbolos izquierda, superficie de dibujo con hojas, rejilla, zoom y conectores ortogonales inteligentes, inspector de propiedades a la derecha; los símbolos deben ser esquemáticos SVG y no tarjetas de flujo. El destino final es un simulador aeronáutico multidominio con importación de planos, pero NO implementes física o reconocimiento automático en este hito.

TAREA 1: realiza un pequeño spike técnico comparando React Flow y JointJS Community con un mini circuito de 6 símbolos, puertos tipados, unión explícita y cruce sin conexión, conexión ortogonal que se mantenga pegada a los terminales cuando movemos un símbolo. Verifica licencias, capacidades, limitaciones y qué habría que desarrollar. Si hay un prototipo anterior, examínalo sin borrar ni sobrescribir datos.

Entregables:
1. `docs/ADR-001-editor.md` con la comparación y decisión argumentada.
2. `docs/PLAN_INCREMENTAL.md` con entregables pequeños y pruebas de aceptación.
3. Un esqueleto local de interfaz solo si se puede crear sin afectar archivos existentes y después de explicar los comandos de instalación necesarios.

Reglas: no usar símbolos copiados sin verificar permisos; no inventar parámetros técnicos aeronáuticos; no ejecutar migraciones destructivas, ni push, commit ni deploy; no declarar comportamiento físico si no se calcula. Usa TypeScript estricto, lógica de datos separada del dibujo y pruebas de topología. Antes de instalar dependencias o hacer cambios extensos, detalla qué vas a cambiar.

Al finalizar informa archivos, comandos, resultados de pruebas, limitaciones y siguiente paso. No continúes con otros hitos automáticamente.
