// Public unranked beta: no telemetry endpoint, storage, queue, timers or network calls.
export function createTelemetry(){return Object.freeze({enabled:()=>false,flush:async()=>{},setEnabled:()=>{},record:()=>{}});}
