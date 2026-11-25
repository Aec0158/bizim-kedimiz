import type {CompactFrame} from './engine/assets';
// v1 fields stay for the iOS layout; v2 adds precomputed frames picked at render time.
export type CatWidgetProps={name:string;catId?:string;portraitUri?:string;hunger:number;joy:number;energy:number;streak:number;streakStatus:string;updatedLabel:string;observedAt:number;feedReadyAt:number;ready:boolean;
 v?:number;frames?:CompactFrame[];sprites?:Record<string,string>};
