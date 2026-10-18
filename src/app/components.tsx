import React, { useEffect, useRef, useState } from "react";
import { CircleHelp, Minus, Plus, X } from "lucide-react";
import type { CardData } from "../render";

export function Dialog({
  title,
  children,
  onClose,
  wide = false,
  full = false,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  wide?: boolean;
  // Full-window workspace (deck browser, deck test).
  full?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = React.useId();
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      className={full ? "dialog full" : wide ? "dialog wide" : "dialog"}
      ref={ref}
      aria-labelledby={titleId}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <header>
        <h2 id={titleId}>{title}</h2>
        <button className="icon-button" aria-label="Fermer" onClick={onClose}>
          <X size={20} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function Quantity({
  value,
  onChange,
  name,
  disabled = false,
  toAdd = false,
}: {
  value: number;
  onChange: (n: number) => void;
  name: string;
  disabled?: boolean;
  // Search results choose how many copies to add, distinct from deck quantities.
  toAdd?: boolean;
}) {
  return (
    <div className="quantity">
      <button
        disabled={disabled || value <= 1}
        onClick={() => onChange(value - 1)}
        aria-label={toAdd ? `Réduire la quantité à ajouter de ${name}` : `Retirer un exemplaire de ${name}`}
      >
        <Minus size={13} />
      </button>
      <input
        aria-label={toAdd ? `Quantité à ajouter de ${name}` : `Quantité de ${name}`}
        type="number"
        min={1}
        max={99}
        value={value}
        disabled={disabled}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isInteger(n) && n >= 1 && n <= 99) onChange(n);
        }}
      />
      <button
        disabled={disabled || value >= 99}
        onClick={() => onChange(value + 1)}
        aria-label={toAdd ? `Augmenter la quantité à ajouter de ${name}` : `Ajouter un exemplaire de ${name}`}
      >
        <Plus size={13} />
      </button>
    </div>
  );
}
export function OptionHelp({name,children}:{name:string;children:React.ReactNode}) {
  const [open,setOpen]=useState(false);
  const anchor=useRef<HTMLButtonElement>(null);
  const [position,setPosition]=useState({left:12,top:12});
  function show(){const rect=anchor.current?.getBoundingClientRect();if(rect)setPosition({left:Math.max(12,Math.min(innerWidth-242,rect.right-230)),top:Math.max(12,Math.min(innerHeight-250,rect.bottom))});setOpen(true);}
  const id=React.useId();
  return <span className="option-help" onMouseEnter={show} onMouseLeave={()=>setOpen(false)}>
    <button ref={anchor} type="button" aria-label={`Aide : ${name}`} aria-expanded={open} aria-describedby={open?id:undefined}
      onFocus={show} onBlur={()=>setOpen(false)}
      onClick={e=>{e.preventDefault();e.stopPropagation();show();}}
      onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setOpen(false);}}}>
      <CircleHelp size={14}/>
    </button>
    {open && <span id={id} role="tooltip" className="option-tooltip" style={position}>{children}</span>}
  </span>;
}

export function BanBadge({card,list}:{card:CardData,list:any}) {
  if(!list?.available)return null;
  if(!card.konami_id)return <span className="ban-badge unknown" title="Statut TCG non vérifié : identifiant Konami absent" aria-label="Statut TCG non vérifié">?</span>;
  const status=list.byKonami?.[card.konami_id];
  if(status==null)return null;
  const label=['Interdite','Limitée à 1','Semi-limitée à 2'][status];
  // Preview lists: the next official list, or announced (non-official) changes.
  const announced=list.announced?.has(String(card.konami_id));
  const origin=announced?'changement annoncé, non officiel':list.source==='official'?`prochaine liste du ${list.effectiveDate}`:`liste du ${list.effectiveDate}`;
  return <span className={`ban-badge ban-${status}${announced?' announced':''}`} role="img" aria-label={`${label} · TCG Advanced · ${origin}`} title={`${label} · TCG Advanced · ${origin}${list.stale?' · dernière liste enregistrée, vérification nécessaire':''}`}>{status===0?'⊘':status}{announced?'*':''}</span>;
}
