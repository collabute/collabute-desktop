import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {SidebarChats} from '../../src/renderer/components/layout/sidebar-chats';
import '../../src/renderer/index.css';
const sessions = [
{id:'1',title:'Hey, what’s on my calendar this week?',preview:'',updatedAt:'2026-08-23T10:00:00Z'},
{id:'2',title:'Catch me up with my team’s latest decisions',preview:'',updatedAt:'2026-08-23T10:00:00Z'},
{id:'3',title:'Help me prepare for the product review',preview:'',updatedAt:'2026-08-23T10:00:00Z'},
];
function Preview(){const [open,setOpen]=useState(true);const [active,setActive]=useState<string|null>('2');const [compact,setCompact]=useState(false);return <div className="flex h-screen bg-background text-foreground"><aside className={(compact?'w-14':'w-[264px]')+' shrink-0 border-r border-border bg-sidebar px-2 py-5'}><div className="mb-6 px-3 text-lg font-semibold">{compact?'C':'Collabute'}</div><nav className="space-y-0.5"><SidebarChats compact={compact} open={open} onOpenChange={setOpen} sessions={sessions} activeSessionId={active} onNewChat={()=>setActive(null)} onOpenSession={setActive}/><button className="flex h-9 w-full items-center rounded-lg bg-sidebar-accent px-3 text-[15px]">{compact?'H':'Home'}</button><button className="h-9 px-3 text-[15px] text-muted-foreground">{compact?'M':'Meetings'}</button></nav></aside><main className="p-8"><p className="mb-4 text-sm">Selected: {active??'New chat'}</p><button className="mr-6" onClick={()=>{document.documentElement.dataset.theme=document.documentElement.dataset.theme==='light'?'dark':'light'}}>Switch theme</button><button onClick={()=>setCompact(!compact)}>Toggle compact</button></main></div>}
createRoot(document.getElementById('root')!).render(<Preview/>);
