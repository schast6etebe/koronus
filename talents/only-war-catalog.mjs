// 0.132.0: таланты Only War, которых нет в книгах Rogue Trader. Краткое описание — из таблиц талантов Only War;
// полные правила — по книге, эффект применяет ведущий (не автоматизировано).
import {OW_TALENT_ROWS} from '../origins/only-war-talents-data.mjs';
export const OW_TALENTS=Object.freeze(OW_TALENT_ROWS.filter(r=>!r[9]).map(([name,tier,a1,a2,req,desc,book,page,spec])=>Object.freeze({
  name,specialized:!!spec,notes:`${desc}${/[.!?]$/.test(desc)?'':'.'} ${book}, стр. ${page}; уровень ${tier}${req?`, требования: ${req}`:''}. Не автоматизировано — применяет ведущий.`,
})));
