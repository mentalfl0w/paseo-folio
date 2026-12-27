import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
export const officeToolNames=["folio_search","folio_read","folio_office"] as const;
export const routeSchema=z.enum(["builtin","external"]);
export type Route=z.infer<typeof routeSchema>;
const name=z.string().min(1).max(128);
export const sessionCapability=z.object({
  provider:name,
  observedAt:z.number(),
  reason:z.enum(["create","resume","refresh","import"]),
  route:z.enum(["builtin","external","off"]),
  toolTransport:z.boolean(),
  mcpTransport:z.boolean(),
  registered:z.array(z.enum(officeToolNames)).max(3),
  blocked:z.array(z.enum(officeToolNames)).max(3),
  occupied:z.array(z.enum(officeToolNames)).max(3),
  otherTools:z.array(name).max(40),
  mcpServers:z.array(name).max(40)
});
export type SessionCapability=z.infer<typeof sessionCapability>;
export const sessionCapabilityRpc=defineRpc({
  name:"folio.session.capabilities",
  input:z.object({workspace:z.string().min(1).max(256),agent:z.string().min(1).max(256)}),
  output:z.object({snapshot:sessionCapability.nullable()})
});
export const pluginInfo=z.object({
  id:name,name:name,enabled:z.boolean(),status:z.enum(["running","disabled","failed"]),
  required:z.boolean()
});
export type PluginInfo=z.infer<typeof pluginInfo>;
export const pluginInventoryRpc=defineRpc({
  name:"folio.plugins.inventory",
  input:z.object({}),
  output:z.object({status:z.enum(["ready","unavailable"]),plugins:z.array(pluginInfo).max(80),partial:z.boolean()})
});
