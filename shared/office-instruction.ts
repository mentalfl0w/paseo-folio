import { stripWorkInstruction } from "./work-instruction";
export const officeInstruction = `如果需要生成或修改 Office 文件，优先使用 folio_office 工具（若可用）；否则在最终回复中按以下格式给出可执行方案，Folio 会在用户确认后生成文件。不要声称方案已经保存。输出名为工作区根目录下新的 .docx/.xlsx/.pptx 文件名，禁止覆盖。每个文件用单独的 fenced code block，语言名 folio-office，内容仅一个 JSON 对象：
Word {"kind":"docx","name":"报告.docx","title":"报告","blocks":[{"kind":"heading","text":"标题"},{"kind":"paragraph","text":"正文"}]}
Excel {"kind":"xlsx","name":"数据.xlsx","sheets":[{"name":"数据","rows":[["项目","数值"],["A",1],["合计",{"formula":"SUM(B2:B2)"}]]}]}
PPT {"kind":"pptx","name":"汇报.pptx","slides":[{"title":"标题","bullets":["要点"]}]}
精确正文替换 {"kind":"replace","source":"原件.docx","name":"修订.docx","before":"原文","after":"新文"}；PPT 同样格式加 "slide":1。仅替换唯一完整文本节点。
精确单元格修改 {"kind":"cell","source":"原件.xlsx","name":"修订.xlsx","sheet":"Sheet1","cell":"B2","before":"1","value":2}。
原文必须真实存在，未知内容先读取，禁止编造。PPT 最多8页，每页1至5条要点，每条最多80字；Excel最多3000个单元格。不要输出外部引用公式。`;
// The launch prompt includes schema examples, not user-provided sources.
export const externalOfficeInstruction=officeInstruction.replace("优先使用 folio_office 工具（若可用）","优先使用已授权且适合的第三方 Office 工具，若不可用，再使用 folio_office 工具（若可用）");
export function officeRequestText(text: string) {
  return stripWorkInstruction(text.replace(officeInstruction,"").replace(externalOfficeInstruction,""));
}
