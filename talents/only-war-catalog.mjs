// 0.132.0: таланты Only War, которых нет в книгах Rogue Trader. Краткое описание — из таблиц талантов Only War;
// 0.137.0: полный текст таланта — из книги; эффект применяет ведущий (не автоматизировано), если не сказано иное.
import {OW_TALENT_ROWS} from '../origins/only-war-talents-data.mjs';
import {OW_TALENT_TEXTS} from './only-war-texts.mjs';
export const OW_TALENTS=Object.freeze(OW_TALENT_ROWS.filter(r=>!r[9]).map(([name,tier,a1,a2,req,desc,book,page,spec])=>Object.freeze({
  name,specialized:!!spec,notes:`${OW_TALENT_TEXTS[name]||`${desc}${/[.!?]$/.test(desc)?'':'.'}`}\n\n${book}, стр. ${page}; уровень ${tier}${req?`, требования: ${req}`:''}. Не автоматизировано — применяет ведущий.`,
})));
