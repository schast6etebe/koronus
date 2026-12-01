export async function difficulty(){
 const f=await foundry.applications.api.DialogV2.input({window:{title:'Условия проверки'},content:'<label>Ситуационный модификатор<input type="number" name="mod" min="-60" max="60" step="1" value="0" required autofocus></label>',ok:{label:'Бросить к100'}});
 return f?Number(f.mod):null;
}

