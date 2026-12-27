import type {WordAnchor,WordEdit,NativeEntry} from "../shared/word-review";
export function nativeWord(bytes:Uint8Array):Promise<NativeEntry[]>;
export function nativeWord(bytes:Uint8Array,action:{choices:(boolean|null)[]}|{edits:WordEdit[];track:boolean;anchor?:WordAnchor;base?:boolean}):Promise<Uint8Array>;
