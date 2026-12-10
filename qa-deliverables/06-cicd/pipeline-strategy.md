# CI/CD — Reserva360

## Estado y alcance

El workflow está implementado en [ci-cd.yml](../../.github/workflows/ci-cd.yml) y ya tiene una ejecución exitosa verificada en GitHub Actions sobre `ubuntu-24.04`. Esta documentación registra además un enlace de ejecución fallida proporcionado por el usuario que actualmente devuelve 404, por lo que su causa no se puede validar de forma independiente.

El pipeline valida el código entregado; no contiene despliegue. Mantiene un único job secuencial para evitar colisiones de puertos y estado en memoria.

## Evidencia remota

| Ejecución | Evidencia y resultado comprobable |
|---|---|
| Exitoso | [Run 48464955537](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48464955537), push a `main`, commit `46c99920a352ce6df97aaee37d813458f05bcced`. GitHub confirma job `Quality gates` exitoso en `ubuntu-24.04`; integración, Pact Consumer/Provider, Playwright, Smoke y Load finalizaron correctamente. Artifact `reserva360-run-48464955537-attempt-1` publicado y disponible hasta el 2026-12-24. |
| Fallido reportado | [Run 48464537534](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48464537534). El enlace proporcionado responde 404 en GitHub CLI y API y no aparece en la lista de ejecuciones accesibles. Se conserva como referencia reportada por el usuario; estado, causa y artifact no verificados independientemente. |
| Negativo controlado | [Run 48466660107](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48466660107), `workflow_dispatch` en `qa/negative-gate-demo`, commit `7b46fa954e90b6e8ebab5f25442ddf63b52e9927`. INT-01 falló por la aserción intencional (esperaba 202, recibió 201); cinco casos pasaron. Pact, Playwright y k6 quedaron omitidos y el paso de artifact tuvo éxito. [Artifact 16364126250](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48466660107/artifacts/16364126250), `reserva360-run-48466660107-attempt-1`, contiene `integration/jest-results.json`; disponible hasta 2026-12-24. |

## Eventos y perfiles

| Evento | Suites obligatorias | Rendimiento |
|---|---|---|
| Pull request hacia `main` | Validación, integración, Pact Consumer/Provider, Playwright | Smoke |
| Push a `main` | Validación, integración, Pact Consumer/Provider, Playwright | Smoke y después Load |
| `workflow_dispatch` | Validación, integración, Pact Consumer/Provider, Playwright | Smoke y, si se selecciona, Stress o Spike |

Load sólo corre en un push a `main` y requiere que los pasos anteriores concluyan correctamente. Stress y Spike requieren dispatch manual; no se ejecutan en cada PR. No hay `continue-on-error` en pruebas obligatorias. Un fallo detiene los pasos posteriores y deja fallido el job.

## Etapas y compatibilidad

1. Checkout con `actions/checkout`.
2. Node.js 22 con cache npm.
3. `npm ci`, basado en el lockfile existente.
4. `npm run validate` comprueba la sintaxis de JavaScript en `src`, `tests` y la configuración Playwright.
5. Se instala k6 2.4.0 con la acción oficial de Grafana `setup-k6-action`, fijada al commit `c47136d33d365efbeb9ae7266908b5dcf98cdece`; se inspeccionan los cuatro scripts.
6. Jest/Supertest, Pact Consumer y Provider, Playwright y Smoke corren en orden.
7. El job agrega Load, Stress o Spike sólo para el evento/perfil definido.
8. `actions/upload-artifact` se ejecuta con `if: always()`, incluso si falló una suite.

Playwright instala Chromium y sus dependencias de Ubuntu mediante `npx playwright install --with-deps chromium`. La configuración conserva `channel: "chrome"` sólo cuando detecta la instalación local de Chrome en Windows; en Ubuntu queda sin canal, de modo que usa el Chromium de Playwright.

Las suites levantan procesos reales con readiness checks y puertos aislados: integración 4101/4102, contratos 4202 y 4301/4302, UI 4500/4501/4502 y k6 4600/4601/4602. Los servicios se reinician antes de las pruebas que consumen inventario. No hay variables secretas requeridas.

## Quality Gates

- `npm ci`, validación JavaScript, pruebas de integración, Consumer/Provider, Playwright y Smoke son gates obligatorios.
- El fallo de cualquiera impide que corran las etapas siguientes y el run no puede quedar exitoso.
- Load conserva los thresholds de la suite y corre únicamente en push a `main`, después de los gates anteriores.
- Stress y Spike son explícitos y manuales; un error en ellos también falla ese run.
- Los HTTP 409 sólo se aceptan como conflicto funcional cuando el cuerpo reporta `ROOM_UNAVAILABLE`; errores de transporte, códigos inesperados y cuerpos distintos fallan los checks.
- El pipeline no fabrica resultados, no altera thresholds, no desactiva TLS y no despliega.

GitHub reporta el job fallido cuando un gate no pasa. Para que eso también bloquee el merge a `main`, se debe habilitar protección de rama/ruleset y requerir el check `Quality gates`; esa configuración requiere acceso al repositorio y no se aplicó desde este workspace.

## Artifacts y aislamiento por ejecución

El job usa `QA_EVIDENCE_ROOT=qa-deliverables/06-cicd/runs/<run_id>-<attempt>`. Los wrappers de Jest y Pact, la configuración Playwright y el runner k6 escriben directamente bajo esta ruta, mientras que las ejecuciones locales mantienen sus directorios habituales. La ruta está en `.gitignore`; no reutiliza ni sube reportes antiguos del checkout.

El artifact se denomina `reserva360-run-<run_id>-attempt-<attempt>` y se retiene 14 días. Puede incluir:

- `run-context.txt`, `k6-version.txt` e inspección de scripts.
- JSON de Jest, Pact del Consumer, salida y resumen de Provider.
- JSON y HTML de Playwright, y test-results/capturas/traces que Playwright genere al fallar.
- JSON raw y salida de consola k6 para los perfiles que alcanzaron a ejecutarse.

Si una etapa no comienza por un fallo previo, sus archivos no aparecen; el artifact sigue conteniendo el contexto y evidencias de las etapas que sí corrieron. El directorio único por run y attempt evita confundirlos con artifacts históricos.

## Validación local

Validaciones ejecutadas en Windows con Node.js 22.20.0 y npm 10.9.3:

| Comprobación | Resultado |
|---|---|
| `npm.cmd ci` | PASS; instalación limpia, 439 paquetes |
| `npm.cmd run validate` | PASS; sintaxis válida en 20 archivos JavaScript |
| `npm.cmd run test:integration` | PASS; 6/6 |
| `npm.cmd run test:contract` | PASS; Consumer 5/5, Provider 7 interacciones |
| Negativa Pact integrada en Provider | PASS; Pact detectó el status mutado 201 frente al 200 real |
| `npm.cmd run test:ui` | PASS; 5/5, usando Chrome local en Windows |
| `npm.cmd run perf:smoke` | PASS; duración completa de 1 minuto, 120 requests, 120/120 checks, 2 reservas y 58 conflictos esperados |
| `k6 inspect` | PASS; cuatro scripts |
| Parseo YAML y aserciones estáticas | PASS; triggers PR/push/manual, rama `main`, runner Ubuntu y permiso `contents: read` |

Los reportes de esta validación están en `local-validation-2026-12-09/`. La ejecución local no demuestra que un run remoto en GitHub haya pasado. Load no se repitió en esta fase; su ejecución local completa y resultados están en la fase de rendimiento.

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

La comprobación se ejecutó en la rama temporal `qa/negative-gate-demo`, creada desde el `main` limpio y sincronizado. Se cambió únicamente la expectativa HTTP de INT-01 de 201 a 202; el código de negocio no se modificó. Localmente, Jest dio 1 fallo intencional y 5 aprobados; el JSON quedó en `qa-deliverables/06-cicd/runs/local-negative-gate-demo/integration/jest-results.json` (ruta local ignorada por Git).

En el [run 48466660107](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48466660107), GitHub reportó `Quality gates` como fallido específicamente en `Integration tests`. Consumer/Provider, instalación de Chromium, Playwright y los perfiles k6 fueron omitidos. `Upload reports and evidence for this run` finalizó correctamente; el artifact incluye el resultado JSON de Jest y el contexto/versiones k6. Esto verifica tanto el bloqueo del pipeline como la retención de evidencia.

Para repetir el dispatch en GitHub: Actions → `Reserva360 CI` → `Run workflow`; seleccionar la rama `qa/negative-gate-demo`, dejar `extended_profile` en `none` y confirmar. Equivalente con GitHub CLI:

```text
gh workflow run ci-cd.yml --repo 091218madrid/Reserva-QA-Final --ref qa/negative-gate-demo --field extended_profile=none
```

La rama se conserva sólo como demostración y no debe fusionarse a `main`. El fallo es intencional y no representa un defecto de Reserva360.

## Limitaciones pendientes

- El run exitoso verifica Ubuntu 24.04, Chromium de Playwright y los gates obligatorios en GitHub. Stress y Spike siguen disponibles sólo mediante dispatch manual.
- El enlace del run fallido inicial no es accesible (404); no se puede corroborar su causa ni sus artifacts hasta disponer de un enlace válido.
- El run negativo confirma el bloqueo de los pasos posteriores y la publicación del artifact. Su branch contiene una aserción intencionalmente incompatible y no debe fusionarse.
- Persisten 18 vulnerabilidades moderadas en dependencias de desarrollo de Jest; la auditoría de producción no reporta vulnerabilidades.
- El pipeline no contiene despliegue ni requiere secretos.
