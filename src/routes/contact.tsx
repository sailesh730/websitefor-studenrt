import { createFileRoute } from '@tanstack/react-router';
import { MarketingNav, Footer, PricingCards, DemoLink } from '../components/study/marketing';
import { FeatureGrid } from '../components/study/features';
import { pageHead } from '../lib/study-config';
export const Route = createFileRoute('/contact')({ head:()=>pageHead('Contact','Let’s start a conversation'), component:Page });
function Page() { return <><MarketingNav/><main><section className="content-hero"><div className="container"><span className="section-kicker">STUDYMIND AI · CONTACT</span><h1>Let’s start a conversation</h1><p>Learn smarter. Understand faster. Remember longer.</p></div></section><section className="container section"><div className="prose-page"><h2>A little more information is on the way.</h2><p>Our public contact channel and school onboarding are not available yet. No messages can be submitted from this page until the owner supplies a contact address or connects an enquiry service.</p><h2>In the meantime, explore.</h2><p>Take a look at the clearly labeled product demo to see the study experience.</p><DemoLink/></div></section></main><Footer/></>; }
