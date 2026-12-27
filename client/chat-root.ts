// Multiple retained Paseo tabs can share a pane, even when only one is visible.
// Stop at the smallest common ancestor of this control, its input and its list.
export function chatRoot(anchor:HTMLElement|null){
 const pane=anchor?.closest<HTMLElement>('[data-testid^="workspace-pane-"]');
 if(!pane)return;
 for(let node=anchor?.parentElement;node;node=node.parentElement){
  const inputs=node.querySelectorAll('[data-testid="message-input-root"]').length;
  const lists=node.querySelectorAll('[data-testid="agent-chat-scroll"]').length;
  if(inputs>1||lists>1)return;
  if(inputs&&lists)return node;
  if(node===pane)break;
 }
}
