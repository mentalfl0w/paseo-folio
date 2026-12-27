import React from "react";
import {type PluginFilePanelProps} from "@getpaseo/plugin/client";
import {FreeOfficePanel} from "./free-editor";
export function FreePresentationEditor(p:PluginFilePanelProps&{exit:()=>void}){return <FreeOfficePanel {...p} kind="presentation"/>;}
