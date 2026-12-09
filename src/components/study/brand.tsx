import { BrainCircuit } from 'lucide-react';
import { Link } from '@tanstack/react-router';
export function Brand({light=false}:{light?:boolean}) {return <Link to="/" className={`brand ${light?'brand-light':''}`} aria-label="StudyMind AI home"><span className="brand-icon"><BrainCircuit size={24}/></span><span>StudyMind<span className="brand-ai"> AI</span></span></Link>;}
