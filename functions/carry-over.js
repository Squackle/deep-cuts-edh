/* One-time hand-off of saved browser data from deepcutsedh.com. */
import {carryOver,CANONICAL_ORIGIN} from "../src/domain-move.js";
export const onRequestPost=({request})=>carryOver(request);
export const onRequestGet=()=>Response.redirect(CANONICAL_ORIGIN+"/",302);
