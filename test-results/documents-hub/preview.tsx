import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DocumentsView } from '../../src/renderer/features/documents/components/documents-view';
import { DocumentSources } from '../../src/renderer/features/documents/components/document-sources';
import { selectDocuments } from '../../src/renderer/features/documents/lib/document-state';
import '../../src/renderer/index.css';
let docs = [
  { id:'doc_'+'1'.repeat(32), name:'Pricing.pdf', access:'private', availableToAi:true, ownerName:'Behrooz', ownerId:'me', mediaType:'application/pdf', status:'ready' },
  { id:'doc_'+'2'.repeat(32), name:'Brand guide.docx', access:'workspace', availableToAi:true, ownerName:'Sarah Chen', ownerId:'sarah', mediaType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document', status:'ready' },
  { id:'doc_'+'3'.repeat(32), name:'Research.pdf', access:'private', availableToAi:true, ownerName:'Behrooz', ownerId:'me', mediaType:'application/pdf', status:'processing' },
  { id:'doc_'+'4'.repeat(32), name:'Old proposal.pdf', access:'private', availableToAi:false, ownerName:'Behrooz', ownerId:'me', mediaType:'application/pdf', status:'ready' },
].map(d=>({...d,size:143200, origin:'chat', createdAt:'2026-09-04T10:00:00Z', updatedAt:'2026-09-04T10:00:00Z', canManage:d.ownerId==='me', canShare:d.ownerId==='me'}));
window.collabute = { documents: {
  capabilities: async()=>({extensions:['.pdf','.docx','.txt','.md','.csv'],maxBytes:10485760,maxFiles:5,enabled:true}),
  list:async()=>docs,
  get:async(id)=>{ const d=docs.find(d=>d.id===id); if(!d) throw Error('Unavailable'); return {...d,sections:[{index:0,label:'Page 1',content:'Collabute pricing\n\nStarter — $19 per month\nFor individuals who want clear meeting notes and reliable answers.\n\nTeams — $39 per seat per month\nShared documents, collaborative workspaces, and team administration.'}]}; },
  update:async(id,patch)=>{docs=docs.map(d=>d.id===id?{...d,...patch}:d);return docs.find(d=>d.id===id)},
  delete:async(id)=>{docs=docs.filter(d=>d.id!==id)},
  download:async()=>{}, retry:async()=>{}, onUploadProgress:()=>()=>{},
}} as any;
function Demo(){const [chat,setChat]=useState(false);const [picker,setPicker]=useState(false);return <div className="flex h-screen bg-background text-foreground"><aside className="w-56 border-r border-border p-5"><p className="mb-10 text-lg font-semibold">Collabute</p>{['Home','Documents','Meetings','Tasks','Routines'].map(label=><button key={label} onClick={()=>setChat(label==='Home')} className={'mb-1 block w-full rounded-lg px-3 py-2 text-left text-sm '+(label===(chat?'Home':'Documents')?'bg-muted font-medium':'text-muted-foreground')}>{label}</button>)}</aside>{chat?<div className="m-auto w-[650px]"><h1 className="mb-6 text-3xl">What would you like to know?</h1><div className="rounded-2xl border p-3"><DocumentSources pickerOpen={picker} onPickerOpenChange={setPicker}/><textarea aria-label="Message" placeholder="Ask about your documents…" className="mt-4 w-full bg-transparent p-3" /></div></div>:<DocumentsView userId="me" onAsk={documents=>{selectDocuments(documents);setChat(true)}}/>}</div>}
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><Demo/></QueryClientProvider>);
