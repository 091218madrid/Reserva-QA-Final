# CI/CD — Reserva360

## Estado y alcance

El workflow está implementado en [ci-cd.yml](../../.github/workflows/ci-cd.yml). GitHub Actions verificó el flujo principal en `ubuntu-24.04`; la comprobación negativa controlada también confirmó el bloqueo de los pasos posteriores y la conservación de evidencias.

El run definitivo [48471572951](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48471572951) valida en GitHub Actions el workflow corregido, incluido el gate de resiliencia y los perfiles Smoke y Load. Los runs anteriores documentados más abajo corresponden a revisiones previas.

El pipeline valida el código entregado; no contiene despliegue. Mantiene un único job secuencial para evitar colisiones de puertos y estado en memoria.

## Evidencia remota

| Ejecución | Evidencia y resultado comprobable |
|---|---|
| Definitiva | [Run 48471572951](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48471572951), push a `main`, commit `b24162e395be525ba9ee804d5c601f3a0b21cf6d`. Conclusión `success`; validación, inspección k6, integración, resiliencia, Pact Consumer/Provider, Playwright, Smoke, Load y publicación del artifact pasaron. Stress/Spike se omitieron por ser perfiles manuales. Artifact `reserva360-run-48471572951-attempt-1`. |
| Exitoso | [Run 48464955537](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48464955537), push a `main`, commit `46c99920a352ce6df97aaee37d813458f05bcced`. Job `Quality gates` exitoso en `ubuntu-24.04`; integración, Pact Consumer/Provider, Playwright, Smoke y Load finalizaron correctamente. Artifact `reserva360-run-48464955537-attempt-1` publicado. Es anterior a la incorporación del gate de resiliencia. |
| Fallido reportado | [Run 48464537534](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48464537534). El enlace proporcionado devuelve 404 en GitHub CLI/API y no aparece en las ejecuciones accesibles. Se conserva como referencia reportada; causa y artifact no verificados independientemente. |
| Negativo controlado | [Run 48466660107](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48466660107), `workflow_dispatch` en `qa/negative-gate-demo`. Falló sólo INT-01 por la aserción temporal 202 frente al 201 real; el resto de integración pasó, Pact/UI/k6 se omitieron y el artifact se publicó. No se fusionó a `main`. |

## Eventos y perfiles

| Evento | Suites obligatorias | Rendimiento |
|---|---|---|
| Pull request hacia `main` | Validación, integración, resiliencia, Pact Consumer/Provider, Playwright | Smoke |
| Push a `main` | Validación, integración, resiliencia, Pact Consumer/Provider, Playwright | Smoke y después Load |
| `workflow_dispatch` | Validación, integración, resiliencia, Pact Consumer/Provider, Playwright | Smoke y, si se selecciona, Stress o Spike |

Load sólo corre en un push a `main` y requiere que los pasos anteriores concluyan correctamente. Stress y Spike requieren dispatch manual; no se ejecutan en cada PR. No hay `continue-on-error` en pruebas obligatorias. Un fallo detiene los pasos posteriores y deja fallido el job.

## Etapas y compatibilidad

1. Checkout con `actions/checkout`.
2. Node.js 22 con cache npm.
3. `npm ci`, basado en el lockfile existente.
4. `npm run validate` comprueba la sintaxis de JavaScript en `src`, `tests` y la configuración Playwright.
5. Se instala k6 2.4.0 con la acción oficial de Grafana `setup-k6-action`, fijada al commit `c47136d33d365efbeb9ae7266908b5dcf98cdece`; se inspeccionan los cuatro scripts.
6. Jest/Supertest, resiliencia, Pact Consumer y Provider, Playwright y Smoke corren en orden.
7. El job agrega Load, Stress o Spike sólo para el evento/perfil definido.
8. `actions/upload-artifact` se ejecuta con `if: always()`, incluso si falló una suite.

Playwright instala Chromium y sus dependencias de Ubuntu mediante `npx playwright install --with-deps chromium`. La configuración conserva `channel: "chrome"` sólo cuando detecta la instalación local de Chrome en Windows; en Ubuntu queda sin canal, de modo que usa el Chromium de Playwright.

Las suites levantan procesos reales con readiness checks y puertos aislados: integración 4101/4102, contratos 4202 y 4301/4302, UI 4500/4501/4502, k6 4600/4601/4602 y resiliencia 4701/4702. Los servicios se reinician antes de las pruebas que consumen inventario. No hay variables secretas requeridas.

## Quality Gates

- `npm ci`, validación JavaScript, pruebas de integración, Consumer/Provider, Playwright y Smoke son gates obligatorios.
- `npm run test:resilience` es un gate adicional secuencial: ejercita únicamente Booking e Inventory locales en puertos aislados. No reemplaza ni debilita los gates previos.
- Los pasos de inspección k6 y Pact Provider que usan `tee` declaran `shell: bash` y `set -euo pipefail`; así propagan fallos de los comandos productores y de cada `k6 inspect`.
- Load conserva los thresholds de la suite y corre únicamente en push a `main`, después de los gates anteriores.
- Stress y Spike son explícitos y manuales; un error en ellos también falla ese run.
- Los HTTP 409 sólo se aceptan como conflicto funcional cuando el cuerpo reporta `ROOM_UNAVAILABLE`; errores de transporte, códigos inesperados y cuerpos distintos fallan los checks.
- El pipeline no fabrica resultados, no altera thresholds, no desactiva TLS y no despliega.

GitHub reporta el job fallido cuando un gate no pasa. Para que eso también bloquee el merge a `main`, se debe habilitar protección de rama/ruleset y requerir el check `Quality gates`; esa configuración requiere acceso al repositorio y no se aplicó desde este workspace.

## Artifacts y aislamiento por ejecución

El job usa `QA_EVIDENCE_ROOT=qa-deliverables/06-cicd/runs/<run_id>-<attempt>`. Los wrappers de Jest y Pact, la configuración Playwright y el runner k6 escriben directamente bajo esta ruta, mientras que las ejecuciones locales mantienen sus directorios habituales. La ruta está en `.gitignore`; no reutiliza ni sube reportes antiguos del checkout.

El artifact se denomina `reserva360-run-<run_id>-attempt-<attempt>` y se retiene 14 días. Puede incluir:

- `run-context.txt`, `k6-version.txt` e inspección de scripts.
- JSON de Jest para integración y resiliencia, observaciones de recuperación, Pact del Consumer, salida y resumen de Provider.
- JSON y HTML de Playwright, y test-results/capturas/traces que Playwright genere al fallar.
- JSON raw y salida de consola k6 para los perfiles que alcanzaron a ejecutarse.

Si una etapa no comienza por un fallo previo, sus archivos no aparecen; el artifact sigue conteniendo el contexto y evidencias de las etapas que sí corrieron. El directorio único por run y attempt evita confundirlos con artifacts históricos.

## Validación local

Validaciones ejecutadas en Windows con Node.js 22.20.0 y npm 10.9.3:

| Comprobación | Resultado |
|---|---|
| `npm.cmd ci` | PASS; instalación limpia, 439 paquetes |
| `npm.cmd run validate` | PASS; sintaxis válida en 23 archivos JavaScript |
| `npm.cmd run test:integration` | PASS; 6/6 |
| `npm.cmd run test:resilience` | PASS; 5/5 en la fase inicial (198.99/214.03 ms) y en la revalidación pre-commit (213.95/228.21 ms) |
| `npm.cmd run test:contract` | PASS; Consumer 5/5, Provider 7 interacciones |
| Negativa Pact integrada en Provider | PASS; Pact detectó el status mutado 201 frente al 200 real |
| `npm.cmd run test:ui` | PASS; 5/5, usando Chrome local en Windows |
| `npm.cmd run perf:smoke` | PASS; duración completa de 1 minuto, 120 requests, 120/120 checks, 2 reservas y 58 conflictos esperados |
| `k6 inspect` | PASS; cuatro scripts |
| Parseo YAML y aserciones estáticas | PASS; triggers PR/push/manual, rama `main`, runner Ubuntu y permiso `contents: read` |

Los reportes de esta validación están en `local-validation-2026-12-09/`. La ejecución local no demuestra que un run remoto en GitHub haya pasado. Load no se repitió en esta fase; su ejecución local completa y resultados están en la fase de rendimiento.

### Revalidación local de cierre — 2026-12-10

`npm.cmd run validate`, `test:integration`, `test:contract`, `test:ui` y `test:resilience` terminaron con exit code 0. La tabla de resultados y la evidencia aislada están en `../08-final-corrections/run-2026-12-10/`. El Consumer fue 5/5, Provider 7 interacciones, Integration 6/6, UI 5/5 y Resilience 5/5 como caracterización.

El test controlado de Bash registró exit code 0 para `false | tee` sin `pipefail` y exit code 1 con `set -euo pipefail`; evidencia: `../08-final-corrections/run-2026-12-10/ci/tee-pipefail-test.txt`. La edición se ejecutó satisfactoriamente en el run remoto 48471572951. No se realizó una mutación negativa remota específica del paso Provider.

## Significado de `thresholds: false` en k6 v2.4.0

El binario local reportó k6 v2.4.0, commit `dd9395906d`. En esa versión el campo `Threshold.LastFailed` se establece como `!passes`; el `summary-export` legacy refleja el estado de fallo. Por tanto:

- `false`: el threshold no falló; aprobado.
- `true`: el threshold falló.

Una prueba controlada con un check sintético produjo `false` y exit code 0 cuando el threshold se cumplió; una segunda produjo `true` y exit code 99 cuando falló. Esto confirma que los `false` del summary raw de Load anterior son consistentes con las marcas de consola y las mediciones bajo los límites. Los JSON raw no se modificaron; la corrección fue documental. Evidencia: [k6-threshold-semantics.json](../05-performance/k6-threshold-semantics.json). Referencia de versión: [código de thresholds de k6 v2.4.0](https://github.com/grafana/k6/blob/v2.4.0/metrics/thresholds.go).

## Auditoría npm

Comandos ejecutados sin modificar dependencias:

```text
npm.cmd audit --json                 -> exit 1
npm.cmd audit --omit=dev --json      -> exit 0
```

| Alcance | Info | Low | Moderate | High | Critical | Total |
|---|---:|---:|---:|---:|---:|---:|
| Árbol completo | 0 | 0 | 18 | 0 | 0 | 18 |
| Sólo dependencias de producción (`--omit=dev`) | 0 | 0 | 0 | 0 | 0 | 0 |

Los 18 avisos moderados pertenecen al árbol de Jest usado para pruebas: `jest` es dependencia directa de desarrollo y los restantes paquetes reportados son dependencias transitivas del runner (`@jest/core`, `@jest/expect`, `@jest/globals`, `@jest/reporters`, `@jest/transform`, `babel-jest`, `babel-plugin-istanbul`, `create-jest`, `glob`, `jest-circus`, `jest-cli`, `jest-config`, `jest-resolve-dependencies`, `jest-runner`, `jest-runtime`, `jest-snapshot`, `test-exclude`). El audit de producción no reportó vulnerabilidades. Se conservan las respuestas JSON completas en `npm-audit-all.json` y `npm-audit-production.json`. No se ejecutó `npm audit fix` ni `npm audit fix --force`; no se cambió la estrategia de dependencias de forma automática.

## Comprobación negativa del pipeline

La comprobación se ejecutó en `qa/negative-gate-demo`; no representa un defecto de negocio y no se fusionó a `main`. El [run 48466660107](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48466660107) falló en Integration por la expectativa alterada; los pasos posteriores se omitieron y el [artifact 16364126250](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48466660107/artifacts/16364126250) conservó `integration/jest-results.json`. Para repetirla: Actions → `Reserva360 CI` → `Run workflow`, seleccionar `qa/negative-gate-demo` y `extended_profile=none`.

## Limitaciones pendientes

- El run 48464955537 verifica Ubuntu 24.04, Chromium, los gates y Load en GitHub. Stress y Spike siguen disponibles sólo mediante dispatch manual.
- El run 48464537534 proporcionado no es accesible (404); no se puede validar su causa.
- La rama `qa/negative-gate-demo` conserva el único cambio intencional a una aserción de test; no debe fusionarse.
- La suite de resiliencia ahora es un gate secuencial; sus resultados locales no demuestran comportamiento productivo ni persistencia durable.
- La ejecución remota confirmó que el Provider y la inspección k6 pasan con la configuración `pipefail`; no se hizo una mutación negativa remota específica del paso Pact Provider.
- Persisten 18 vulnerabilidades moderadas en dependencias de desarrollo de Jest; la auditoría de producción no reporta vulnerabilidades.
- El pipeline no contiene despliegue ni requiere secretos.
