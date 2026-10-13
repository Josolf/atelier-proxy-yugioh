// null/undefined means the complete deck; a map is an explicit subset.
export const printableEntries = entries => entries.filter(e=>e.disabled!==true);
export function selectedEntries(entries, selection) {
  if(selection==null)return entries.map(e=>({...e}));
  return entries.flatMap(e=>{
    const requested=selection[e.key];
    const quantity=Number.isInteger(requested)?Math.max(0,Math.min(requested,e.quantity)):0;
    return quantity?[{...e,quantity}]:[];
  });
}
