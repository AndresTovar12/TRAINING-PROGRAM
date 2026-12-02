// deno-lint-ignore-file no-explicit-any
/* LO QUE LAS HERRAMIENTAS NECESITAN DEL SERVIDOR MCP (1 dic 2026). Cada archivo de herramientas solo llama `registerTool(nombre, definición, función)`.
   Antes importaban el tipo de la pieza vieja (`@modelcontextprotocol/sdk`); la nueva (`@modelcontextprotocol/server` 2.x) es más estricta con las
   definiciones armadas por partes (`...(esMaster ? {...} : {})`). La conversión al formato nuevo se hace UNA vez, en `servidor.ts` (`conEsquemas`). */
export type McpServer = {
  registerTool: (nombre: string, definicion: Record<string, any>, fn: (args: any, ctx?: any) => any) => unknown
}
