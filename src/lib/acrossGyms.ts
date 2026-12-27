import type { GymElement, GymWithColors } from '@/hooks/useGyms';
import { assetCaption, assetLink, collections, groupTitle, matchesAsset } from './assetLibrary';
import { publicGraphics } from './publicGraphics';

export type Entry = { gym:GymWithColors; item:GymElement };
export type Topic = { key:string; type:string; label:string; entries:Entry[]; coverage:number };
const coverage=(entries:Entry[])=>new Set(entries.map(e=>e.gym.id)).size;

export function publicEntries(gyms: GymWithColors[]): Entry[] {
  return gyms.flatMap(gym => publicGraphics(gym.elements).map(item => ({gym,item})));
}

// A title is only comparable within its type. Leave unnamed originals independent.
// Same-name variations stay available, while a gym contributes once to coverage.
export function assetTopics(entries: Entry[]): Topic[] {
  const byId = new Map(entries.map(entry => [entry.item.id, entry]));
  const topics = new Map<string, Topic>();
  for (const { type, items } of collections(entries.map(entry=>entry.item))) {
    for (const item of items) {
      const title = item.display_name?.trim().toLowerCase().replace(/\s+/g,' ');
      const key = JSON.stringify([type, title || item.id]);
      if (!topics.has(key)) topics.set(key,{key,type,label:assetCaption(item),entries:[],coverage:0});
      topics.get(key)!.entries.push(byId.get(item.id)!);
    }
  }
  const labels = new Set<string>();
  const repeated = new Set<string>();
  for (const topic of topics.values()) {
    if (labels.has(topic.label)) repeated.add(topic.label);
    labels.add(topic.label);
  }
  return [...topics.values()].map(topic => ({
    ...topic,
    label: repeated.has(topic.label) ? groupTitle(topic.type)+' · '+topic.label : topic.label,
    coverage: coverage(topic.entries),
  }));
}

// Keep the same names and representative artwork when filtering the library.
export function visibleTopics(inventory:Topic[], matches:Entry[]) {
  const visible=new Set(matches.map(e=>e.item.id));
  return inventory.flatMap((topic,i)=>{
    const entries=topic.entries.filter(e=>visible.has(e.item.id));
    if(!entries.length) return [];
    const face=topic.entries[i%topic.entries.length];
    return [{...topic,entries,face:visible.has(face.item.id)?face:entries[0],coverage:coverage(entries)}];
  });
}

export function searchEntry({gym,item}:Entry, query:string) {
  const gymWords = (gym.code+' '+gym.name).toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every(word=>gymWords.includes(word)||matchesAsset(item,word));
}

export function sharedSource(item:GymElement) {
  return item.svg_data.startsWith('/brand-elements/') && item.element_type === 'contact'
    ? assetLink(item.svg_data) : item.svg_data;
}
