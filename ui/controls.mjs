// Режим «Коронус» на левой панели: только выбор и три вида битв (глобальная, наземная, космическая).
// Династии, режим ведущего, среда, время и сессия — в окне «Коронус» в нижнем левом углу (ui/dock.mjs).
import './dock.mjs';
const MOVED=['korStrategy','gwTactical','korSpace'];
export function setFactionsOpener(){/* совместимость: кнопка фракций теперь в окне «Коронус» */}
Hooks.once('ready',()=>{
  // Регистрируемся после всех модулей системы, чтобы забрать их кнопки.
  Hooks.on('getSceneControlButtons',controls=>{
    const tokens=controls.tokens;if(!tokens?.tools)return;
    const tools={select:{name:'select',title:'Выбор токенов',icon:'fa-solid fa-expand',order:0,toggle:false}};
    let order=1;
    for(const id of MOVED){const t=tokens.tools[id];if(!t)continue;tools[id]={...t,order:order++};delete tokens.tools[id];}
    delete tokens.tools.koronusGM;
    controls.koronus={name:'koronus',title:'Коронус: битвы',icon:'fa-solid fa-skull',layer:'tokens',order:(tokens.order??0)+0.5,visible:true,activeTool:'select',tools};
  });
  ui.controls?.render?.({reset:true});
});
