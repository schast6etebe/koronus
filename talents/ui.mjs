import { availableActions } from "./model.mjs";
import { request, record } from "../weapons/runtime.mjs";
const esc = (s) => foundry.utils.escapeHTML(String(s));
export async function talentAction(actor, id) {
  const a = availableActions(actor).find((x) => x.id === id);
  if (!a) return;
  const data = { id };
  const marked = Array.from(game.user?.targets || [])[0];
  if (marked) data.targetUuid = marked.document?.uuid || marked.uuid;
  if (id === "luminenCharge") {
    const {LUMINEN_DIFFICULTY}=await import('./mechanicus.mjs');
    const f = await foundry.applications.api.DialogV2.input({window:{title:a.name},content:`<label>Что запитать<select name="difficulty">${LUMINEN_DIFFICULTY.map(([v,l])=>`<option value="${v}"${v===0?' selected':''}>${esc(l)}</option>`).join('')}</select></label><p>Минута медитации и песнопений. Провал — уровень усталости.</p>`,ok:{label:'Запитать'}});
    if (!f) return;
    data.difficulty = Number(f.difficulty ?? f.get?.("difficulty")) || 0;
  }
  if (id === "organicMachine") {
    const {ORGANIC_CHOICES}=await import('./expansion.mjs');const taken=actor.getFlag('koronus','organicMachine')||[];
    const f = await foundry.applications.api.DialogV2.input({window:{title:a.name},content:`<p>Уже выбрано: ${esc(taken.join(', ')||'ничего')}.</p><label>Мутация или особенность<select name="choice">${ORGANIC_CHOICES.filter(n=>!taken.includes(n)).map(n=>`<option>${esc(n)}</option>`).join('')}</select></label>`,ok:{label:'Получить'}});
    if (!f) return;
    data.choice = f.choice ?? f.get?.("choice");
  }
  if (["wholeGreater","techTriumph"].includes(id)) {
    const {sessionActionContext}=await import('./session.mjs');
    let extra; try { extra = await sessionActionContext(actor, id); } catch (e) { return ui.notifications.warn(e.message); }
    if (!extra) return;
    Object.assign(data, extra);
  }
  if (id === "unjam") {
    const weapons = record(actor).weapons.filter((w) => w.carried && w.jammed);
    if (!weapons.length) return ui.notifications.warn("Нет оружия с осечкой.");
    const f = await foundry.applications.api.DialogV2.input({
      window: { title: a.name },
      content: `<label>Оружие<select name="weaponId">${weapons.map((w) => `<option value="${esc(w.id)}">${esc(w.name)}</option>`).join("")}</select></label>`,
      ok: { label: "Устранить осечку" },
    });
    if (!f) return;
    data.weaponId = f.weaponId ?? f.get?.("weaponId") ?? f.object?.weaponId;
  } else if (["meditation", "electrical", "foresight", "prosanguine", "autosanguine", "flagellant"].includes(id)) {
    if (
      !(await foundry.applications.api.DialogV2.confirm({
        window: { title: a.name },
        content: `<p>${esc(a.label)}. Время уже прошло без помех?</p>`,
      }))
    )
      return;
  }
  return request(actor, null, "talent:use", data);
}
