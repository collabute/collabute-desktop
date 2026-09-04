import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Tabs} from '../../src/renderer/components/ui/tabs';
import '../../src/renderer/index.css';
function Preview(){const [active,setActive]=useState('transcript');const tabs=[{id:'overview',label:'Overview'},{id:'notes',label:'Notes'},{id:'ai',label:'AI'},{id:'transcript',label:'Transcript'}];return <main className="min-h-screen bg-background p-8 text-foreground"><div className="w-[480px] max-w-full"><Tabs tabs={tabs} activeTab={active} onChange={setActive} ariaLabel="Meeting sections" className="w-max [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" showTrack={false}/></div><div className="mt-10 w-40"><Tabs tabs={tabs} activeTab={active} onChange={setActive} ariaLabel="Narrow meeting sections" className="w-max [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" showTrack={false}/></div></main>};createRoot(document.getElementById('root')!).render(<Preview/>);
