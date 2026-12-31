# ADR-012: Componentes compuestos y biblioteca de relés aeronáuticos (Fase 2.1)

- **Estado:** implementado en modelo (`aeronautical-relays.ts`, `domain.ts`, `App.tsx` lectura de instancias) y verificado con pruebas unitarias; **pendiente de integración en la interfaz CAD, prueba interactiva de relé compuesto (K2) y auditoría gráfica en navegador**.
- **Fecha:** 2026-12-29.
- **Alcance:** representación de relés aeronáuticos (págs. 57–58 de *SIMBOLOGÍA Y ESQUEMÁTICOS AERONÁUTICOS Rev.1*) e identidad compartida de componentes compuestos en el CAD.

## Decisiones

1. **Identidad de dispositivo vs. representación gráfica (`ComponentInstance`):**
   - Un dispositivo físico lógico (por ejemplo `K2`) comparte `deviceInstanceId` entre todas sus representaciones (bobina y contactos) colocadas en la misma hoja o en hojas distintas.
   - Cada representación colocada en el lienzo tiene `symbolUseId` propio, `representationRole` (`coil` | `contact`), `representationId`, posición, rotación, terminales independientes y `definitionRevisionId` fijado al catálogo maestro.
   - Compartir `deviceInstanceId` **no** genera conexiones eléctricas ficticias entre bobina y contactos; la relación electromecánica es semántica.
2. **Modelos de relés incluidos (`app/src/component-catalog/aeronautical-relays.ts`):**
   - Pág. 57: SPST (`aero.relay.spst`), DPST (`aero.relay.dpst`), SPDT (`aero.relay.spdt`), DPDT (`aero.relay.dpdt`), Contactor Heavy Duty (`aero.relay.heavy-duty-contactor`).
   - Pág. 58: Relé electromecánico `X1/X2` + `A1/A2/A3` (`aero.relay.electromechanical-x1x2-a1a2a3`) y Relé multipolar 4 grupos `X1/X2` + `A1–A3`, `B1–B3`, `C1–C3`, `D1–D3` (`aero.relay.multipolar-4pdt`).
3. **Bobina simple y bobina doble:**
   - Bobina simple: terminales `X1`, `X2`.
   - Bobina doble: estructura de datos con terminales `X1`, `X2` e `Y1`, `Y2`, relación funcional entre bobinas marcada como `unknown` y estado `unvalidated`, sin inventar representación gráfica ni parámetros eléctricos.
4. **Compatibilidad:**
   - Los campos `deviceInstanceId`, `symbolUseId`, `representationRole` y `representationId` son opcionales en `ComponentInstance` y `parseProjectJson`, conservando compatibilidad total con proyectos anteriores.
