import type { Artwork } from './logoStudio';
import type { GymWithColors } from '@/hooks/useGyms';

// These are the six reviewed treatments on the TIGAR files. Match the saved
// treatment across gyms. A pill-shaped frame or an italic filename is not
// evidence that another gym has the corresponding lettering treatment.
export const lettering = [
  { label: 'Pill banner', treatment: 'Raised navy lettering, orange outline, striped claw and rounded Gymnastics banner' },
  { label: 'Raised · transparent', treatment: 'Raised navy lettering, orange outline, white claw and white block Gymnastics between blue bars' },
  { label: 'Raised · navy', treatment: 'Raised navy lettering, orange outline, white claw and white block Gymnastics on shaded navy' },
  { label: 'Athletic italic', treatment: 'Orange lettering with italic white athletic block type' },
  { label: 'Tall condensed', treatment: 'Orange lettering with tall condensed white type' },
  { label: 'Textured block', treatment: 'Textured raised navy lettering with orange outline, white claw and white block Gymnastics on solid navy' },
] as const;

export const finishes = [
  { id: 'brand', label: 'Full color' },
  { id: 'cream', label: 'Cream & silver' },
  { id: 'light', label: 'Light lettering' },
  { id: 'badge', label: 'Raised badge' },
] as const;

export type Finish = typeof finishes[number]['id'];
export type MatrixScope = { reference?:number; gymId?:string; finish?:Finish };
const normalize = (s?:string|null) => s?.trim().toLowerCase().replace(/\s+/g,' ') ?? '';

export function finishOf(a:Artwork):Finish|undefined {
  const t=normalize(a.logo.treatment);
  if (t==='textured raised circle badge') return 'badge';
  if (t!=='textured raised') return;
  // Colorway is descriptive in existing records. Never re-file a logo just
  // because it contains a word like "cream" in its upload name.
  const c=normalize(a.logo.colorway);
  if (/\bcream\b/.test(c)) return 'cream';
  if (/^(white |light lettering|dark backgrounds)/.test(c)) return 'light';
  return 'brand';
}

function sampleIndex(a:Artwork) {
  const term=normalize(a.logo.treatment);
  return term?lettering.findIndex(v=>normalize(v.treatment)===term):-1;
}

// A white secondary line can vanish even though most pixels are saturated.
// Keep preview surfaces consistent from the matrix into compare and full screen.
export function darkSurface(a:Artwork) {
  const finish=finishOf(a);
  return finish==='cream'||finish==='light'||(a.gym.code==='TIG'&&finish==='brand')||
    (a.logo.has_alpha!==false&&sampleIndex(a)!==-1);
}

export function raisedMatrix(catalog:{ gym:GymWithColors; items:Artwork[] }[]) {
  const columns=catalog.map(({gym,items})=>{
    const groups:Record<Finish, Artwork[]>={brand:[],cream:[],light:[],badge:[]};
    const references=lettering.map(()=>[] as Artwork[]);
    for (const a of items) {
      const finish=finishOf(a);
      if (finish) groups[finish].push(a);
      const i=sampleIndex(a);
      if(i!==-1) references[i].push(a);
    }
    return {gym,groups,references};
  }).sort((a,b)=>Number(b.gym.code==='TIG')-Number(a.gym.code==='TIG'));
  const source=columns.find(c=>c.gym.code==='TIG');
  const samples=lettering.map((style,i)=>({...style,file:source?.references[i][0],i}));
  const rows=finishes.map(f=>({...f,
    coverage:columns.filter(c=>c.groups[f.id].length).length,
    files:columns.flatMap(c=>c.groups[f.id]),
  }));
  const related=rows.flatMap(r=>r.files);
  const files=[...samples.flatMap(s=>s.file?[s.file]:[]),...related];
  return {columns,rows,samples,related,files};
}
export type Matrix = ReturnType<typeof raisedMatrix>;

export function matrixFiles(m:Matrix,scope:MatrixScope) {
  if(scope.reference!=null && m.samples[scope.reference]?.file) {
    const index=scope.reference;
    return m.columns.flatMap(c=>c.references[index].length?c.references[index]:c.groups.brand.slice(0,1));
  }
  if(scope.gymId) {
    const column=m.columns.find(c=>c.gym.id===scope.gymId);
    if(column) return m.rows.flatMap(r=>column.groups[r.id]);
  }
  if(scope.finish) return m.rows.find(r=>r.id===scope.finish)?.files??[];
  return m.files;
}
