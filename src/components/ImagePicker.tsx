import { useRef, useState } from "react";
import { Camera, FolderOpen, Images, ImagePlus, X } from "lucide-react";
import { resizeImage } from "../lib/image";
import { toast } from "./ui";

/** Campo "Imagem": caixa escura com menu Fototeca / Tirar Foto / Escolher Arquivo. */
export function ImagePicker({ value, onChange }: { value?: string; onChange: (v: string) => void }) {
  const [menu, setMenu] = useState(false);
  const lib = useRef<HTMLInputElement>(null), cam = useRef<HTMLInputElement>(null), file = useRef<HTMLInputElement>(null);
  const pick = async (f?: File | null) => {
    if (!f) return;
    try { onChange(await resizeImage(f)); } catch { toast("Não foi possível ler a imagem", "⚠️"); }
  };
  const input = (ref: React.RefObject<HTMLInputElement | null>, capture?: boolean) => (
    <input ref={ref} type="file" accept="image/*" {...(capture ? { capture: "environment" as const } : {})} hidden
      onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; setMenu(false); }} />
  );
  return (
    <div className="relative">
      <button type="button" onClick={() => setMenu((m) => !m)} aria-label={value ? "Trocar imagem" : "Adicionar imagem"} aria-haspopup="menu" aria-expanded={menu}
        className="relative w-full h-32 rounded-xl bg-raised border border-line overflow-hidden flex items-center justify-center gap-2 text-sm text-mute hover:border-faint transition">
        {value ? <img src={value} alt="Capa da meta" className="absolute inset-0 w-full h-full object-cover" /> : <><ImagePlus size={18} />Adicionar imagem</>}
      </button>
      {value && <button type="button" aria-label="Remover imagem" onClick={() => onChange("")} className="absolute top-2 right-2 h-7 w-7 rounded-full bg-black/70 text-white flex items-center justify-center"><X size={14} /></button>}
      {menu && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
          <div role="menu" className="absolute z-20 left-1/2 -translate-x-1/2 top-[70%] w-56 rounded-2xl border border-line bg-surface shadow-2xl overflow-hidden animate-pop">
            {[{ l: "Fototeca", i: <Images size={17} />, r: lib }, { l: "Tirar Foto", i: <Camera size={17} />, r: cam }, { l: "Escolher Arquivo", i: <FolderOpen size={17} />, r: file }].map((o, k) => (
              <button key={o.l} type="button" role="menuitem" onClick={() => o.r.current?.click()} className={`w-full flex items-center justify-between px-4 h-11 text-sm hover:bg-raised ${k ? "border-t border-line" : ""}`}>{o.l}{o.i}</button>
            ))}
          </div>
        </>
      )}
      {input(lib)}{input(cam, true)}{input(file)}
    </div>
  );
}
