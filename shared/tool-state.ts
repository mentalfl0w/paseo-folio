import type {SessionCapability,officeToolNames} from "./capability";
import type {WorkRun} from "./work-run";
type Name=typeof officeToolNames[number];
const kinds={folio_read:"read",folio_search:"search",folio_office:"write"} as const;
export function toolState(s:SessionCapability,name:Name,work?:WorkRun,segment?:number){
  const availability=s.route==="off"?"off":!s.toolTransport?"unsupported":
    s.blocked.includes(name)?"blocked":s.occupied.includes(name)?"occupied":
    s.registered.includes(name)?"registered":"missing";
  // A prior success must not mask a later failure or a missing registration.
  const latest=availability==="registered" && segment!==undefined && work && work.turn>=segment
    ? [...work.steps].reverse().find(step=>step.kind===kinds[name])?.state : undefined;
  return {availability,latest} as const;
}
