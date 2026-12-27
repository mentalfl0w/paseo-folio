import type {WordEdit,NativeEntry} from "../shared/word-review";
export function nativeWord(bytes:Uint8Array):Promise<NativeEntry[]>;
export function nativeWord(bytes:Uint8Array,action:{choices:(boolean|null)[]}|{edits:WordEdit[];track:boolean}):Promise<Uint8Array>;
