import { Page, Section, Text, Callout, Table, NumberedList, Steps, Properties, Segmented, TableOfContents, Button as CanvasButton, useState, useEffect, useMemo, useRef, useGrokTheme, type CSSProperties, type KeyboardEvent, type ReactNode, type MouseEvent, type ChangeEvent } from "grok/canvas";
const C = { bg: "#070a16", rail: "#0b1020", panel: "#151c36", panel2: "#1a2240", raised: "#1c2444", line: "#2e3860", line2: "#3a4570", text: "#f7f8fc", text2: "#e3e7f3", muted: "#c5cbe0", faint: "#b4bcd6", you: "#f5a524", youInk: "#f5c46a", agent: "#60a5fa", agentInk: "#93c5fd", ok: "#4ade80", okInk: "#86efac", bad: "#f87171", violet: "#8b7bff", violet2: "#5b6cff", lilac: "#c4b5fd" };
const usd = (n: number) => "US$ " + n.toFixed(2).replace(".", ",");
const CSS = ".om .om-upd-pop.om-up2{width:368px;gap:14px;padding:16px;border-radius:16px;background:rgba(24,31,60,.78)!important;-webkit-backdrop-filter:blur(16px) saturate(140%);backdrop-filter:blur(16px) saturate(140%);border:1px solid #2e3860;box-shadow:0 18px 48px -16px #000000b3,0 0 0 1px #8b7bff14,inset 0 1px 0 #ffffff0d;animation:om-up2-in .15s ease-out;transform-origin:0% 100%}.om .om-up2::before{display:none}@keyframes om-up2-in{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}}.om .om-up2-badge{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;flex:none;background:linear-gradient(135deg,#8b7bff,#5b6cff);box-shadow:0 0 0 1px #ffffff1f inset,0 6px 20px -4px #7c6cffb3}.om .om-up2-x{width:30px!important;height:30px!important;margin:-4px -4px 0 0}.om .om-up2-link{margin-top:10px;display:inline-flex;align-items:center;gap:4px;border:0;background:none;padding:2px 0;color:#c4b5fd;font-size:12.5px;font-weight:600;cursor:pointer}.om .om-up2-link:hover{text-decoration:underline;text-underline-offset:3px}.om .om-up2-check{display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:10px;border:1px solid #2e3860;background:#ffffff06;text-align:left;cursor:pointer}.om .om-up2-check:hover{background:#ffffff0d}.om .om-up2-primary{flex:1;height:38px;border-radius:10px;border:0;background:linear-gradient(135deg,#8b7bff,#5b6cff);color:#fff!important;font-weight:600;font-size:13px;box-shadow:0 6px 20px -6px #7c6cffb3;cursor:pointer}.om .om-up2-ghost{height:38px;padding:0 14px;border-radius:10px;border:1px solid #2e3860;background:transparent;color:#f7f8fc!important;font-weight:600;font-size:13px;display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer}.om .om-up2-ghost:hover{background:#ffffff0d;border-color:#3a4570}.om .om-up2 button:focus-visible{outline:2px solid #c5cbe0!important;outline-offset:2px}.om .om-up2-track{height:4px;border-radius:2px;background:#ffffff14;overflow:hidden}.om .om-up2-fill{height:100%;border-radius:2px;background:linear-gradient(90deg,#8b7bff,#5b6cff,#8b7bff);background-size:200% 100%;animation:om-up2-shim 1.2s linear infinite;transition:width .12s linear}@keyframes om-up2-shim{from{background-position:200% 0}to{background-position:0 0}}.om .om-up2-ring{stroke-dasharray:1;stroke-dashoffset:1;animation:om-up2-draw .45s ease-out forwards}.om .om-up2-tick{stroke-dasharray:1;stroke-dashoffset:1;animation:om-up2-draw .3s .35s ease-out forwards}@keyframes om-up2-draw{to{stroke-dashoffset:0}}@media (prefers-reduced-motion:reduce){.om .om-upd-pop.om-up2,.om .om-up2-fill{animation:none}.om .om-up2-ring,.om .om-up2-tick{animation:none;stroke-dashoffset:0}.om .om-up2-fill{transition:none}}.om header button.om-ib[data-state=open],.om header button.om-ib[data-state=open]:hover,.om header button.om-ib[data-state=open]:focus,.om header button.om-ib[data-state=open]:focus-visible,.om header button.om-ib[data-state=open]:active,.om header button.om-ib[data-state=open][aria-expanded=true],.om nav button.om-upd-btn[data-state=open],.om nav button.om-upd-btn[data-state=open]:hover,.om nav button.om-upd-btn[data-state=open]:focus,.om nav button.om-upd-btn[data-state=open]:focus-visible,.om nav button.om-upd-btn[data-state=open]:active,.om nav button.om-upd-btn[data-state=open][aria-expanded=true]{background:#f7f8fc!important;background-color:#f7f8fc!important;color:#4338ca!important;opacity:1!important;filter:none!important}.om header button.om-ib[data-state=open] svg,.om header button.om-ib[data-state=open] svg *,.om header button.om-ib[data-state=open]:hover svg,.om header button.om-ib[data-state=open]:hover svg *,.om header button.om-ib[data-state=open]:focus svg,.om header button.om-ib[data-state=open]:focus svg *,.om header button.om-ib[data-state=open]:focus-visible svg,.om header button.om-ib[data-state=open]:focus-visible svg *,.om header button.om-ib[data-state=open]:active svg,.om header button.om-ib[data-state=open]:active svg *,.om header button.om-ib[data-state=open][aria-expanded=true] svg,.om header button.om-ib[data-state=open][aria-expanded=true] svg *,.om nav button.om-upd-btn[data-state=open] svg,.om nav button.om-upd-btn[data-state=open] svg *,.om nav button.om-upd-btn[data-state=open]:hover svg,.om nav button.om-upd-btn[data-state=open]:hover svg *,.om nav button.om-upd-btn[data-state=open]:focus svg,.om nav button.om-upd-btn[data-state=open]:focus svg *,.om nav button.om-upd-btn[data-state=open]:focus-visible svg,.om nav button.om-upd-btn[data-state=open]:focus-visible svg *,.om nav button.om-upd-btn[data-state=open]:active svg,.om nav button.om-upd-btn[data-state=open]:active svg *,.om nav button.om-upd-btn[data-state=open][aria-expanded=true] svg,.om nav button.om-upd-btn[data-state=open][aria-expanded=true] svg *{stroke:#4338ca!important;color:#4338ca!important;fill:none!important;opacity:1!important;visibility:visible!important}.om header button.om-ib[data-state=closed],.om header button.om-ib[data-state=closed]:focus,.om header button.om-ib[data-state=closed]:focus-visible,.om header button.om-ib[data-state=closed]:active,.om nav button.om-upd-btn[data-state=closed],.om nav button.om-upd-btn[data-state=closed]:focus,.om nav button.om-upd-btn[data-state=closed]:focus-visible,.om nav button.om-upd-btn[data-state=closed]:active{background:transparent!important;background-color:transparent!important;color:#c5cbe0!important}.om header button.om-ib[data-state=closed]:hover,.om nav button.om-upd-btn[data-state=closed]:hover{background:#ffffff14!important;color:#f7f8fc!important}.om header button.om-ib[data-state=closed] svg *,.om header button.om-ib[data-state=closed] svg,.om header button.om-ib[data-state=closed]:hover svg *,.om header button.om-ib[data-state=closed]:hover svg,.om header button.om-ib[data-state=closed]:focus svg *,.om header button.om-ib[data-state=closed]:focus svg,.om header button.om-ib[data-state=closed]:focus-visible svg *,.om header button.om-ib[data-state=closed]:focus-visible svg,.om header button.om-ib[data-state=closed]:active svg *,.om header button.om-ib[data-state=closed]:active svg,.om nav button.om-upd-btn[data-state=closed] svg *,.om nav button.om-upd-btn[data-state=closed] svg,.om nav button.om-upd-btn[data-state=closed]:hover svg *,.om nav button.om-upd-btn[data-state=closed]:hover svg,.om nav button.om-upd-btn[data-state=closed]:focus svg *,.om nav button.om-upd-btn[data-state=closed]:focus svg,.om nav button.om-upd-btn[data-state=closed]:focus-visible svg *,.om nav button.om-upd-btn[data-state=closed]:focus-visible svg,.om nav button.om-upd-btn[data-state=closed]:active svg *,.om nav button.om-upd-btn[data-state=closed]:active svg{color:inherit!important;stroke:currentColor!important}.om header button.om-av,.om header button.om-av:focus,.om header button.om-av:focus-visible,.om header button.om-av:active,.om header button.om-av[aria-expanded=true]{background:transparent!important;background-color:transparent!important;color:#c4b5fd!important;border:1.5px solid #f7f8fc!important;padding:0!important;font-family:inherit}.om header button.om-av:hover{background:#ffffff14!important;color:#c4b5fd!important}.om header button.om-av:focus-visible{outline:2px solid #c5cbe0!important;outline-offset:2px}.om .om-av{width:34px;height:34px;flex:none;align-self:center;box-sizing:border-box;border-radius:17px;display:grid;place-items:center;font-size:12.5px;line-height:1;font-weight:600;letter-spacing:.02em;color:#c4b5fd;background:transparent;border:1.5px solid #f7f8fc;cursor:pointer;transition:background .15s}.om .om-av:hover{background:#ffffff14}.om .om-upd-btn,.om .om-ib{background:transparent!important}.om .om-upd-btn:hover,.om .om-ib:hover{background:#ffffff14!important;color:#f7f8fc!important}.om .om-upd-btn:focus-visible,.om .om-ib:focus-visible{outline:2px solid #c5cbe0!important;outline-offset:2px}.om .om-upd-btn.om-on,.om .om-ib.om-on,.om .om-upd-btn.om-on:hover,.om .om-ib.om-on:hover{background:#f7f8fc!important;color:#4338ca!important;box-shadow:0 0 0 1px #ffffff55,0 6px 18px -6px #8b7bff99}.om .om-upd-btn.om-on .om-upd-dot{background:#7c3aed;box-shadow:0 0 0 2px #f7f8fc,0 0 10px 3px #8b7bffaa}.om .om-ib.om-on .om-dot-you{box-shadow:0 0 0 2px #f7f8fc!important}.om-upd-btn{position:relative;margin-top:auto;width:36px;height:36px;display:grid;place-items:center;border:0;border-radius:11px;background:transparent;color:#b4bcd6;padding:0;transition:background .15s,color .15s}.om-upd-btn:hover,.om-upd-btn.om-on{background:#8b7bff1f;color:#f7f8fc}.om-upd-btn:focus-visible{outline:2px solid #c5cbe0;outline-offset:2px}.om-upd-btn svg{transition:transform .25s ease}.om-upd-btn:hover svg{transform:translateY(-1px)}.om-upd-dot{position:absolute;top:5px;right:5px;width:8px;height:8px;border-radius:4px;background:#a78bfa;box-shadow:0 0 0 2px #0b1020,0 0 8px 2px #8b7bffaa;animation:om-glow 2s ease-in-out infinite}@keyframes om-glow{0%,100%{box-shadow:0 0 0 2px #0b1020,0 0 4px 1px #8b7bff66}50%{box-shadow:0 0 0 2px #0b1020,0 0 12px 4px #8b7bffcc}}.om-upd-pop{position:absolute;left:60px;bottom:46px;width:344px;max-width:calc(100% - 76px);z-index:45;display:flex;flex-direction:column;gap:14px;padding:16px;border-radius:16px;background:#1a2240;border:1px solid #3a4570;box-shadow:0 24px 60px -12px #000c,0 0 0 1px #8b7bff1a;color:#f7f8fc;outline:none;animation:om-pop .16s ease-out}.om-upd-pop:focus-visible{box-shadow:0 0 0 2px #c5cbe0,0 24px 60px -12px #000c}.om-upd-pop::before{content:'';position:absolute;left:-6px;bottom:22px;width:10px;height:10px;background:#1a2240;border-left:1px solid #3a4570;border-bottom:1px solid #3a4570;transform:rotate(45deg)}@keyframes om-pop{from{opacity:0;transform:translateX(-4px) scale(.98)}to{opacity:1;transform:none}}.om-gear svg circle{transition:transform .25s ease}.om-gear:hover .om-k1{transform:translateX(-4px)}.om-gear:hover .om-k2{transform:translateX(4px)}@media (prefers-reduced-motion:reduce){.om-upd-dot,.om-upd-pop{animation:none}.om-gear svg circle,.om-upd-btn svg{transition:none}}.om-rail-item::before{content:'';position:absolute;left:-8px;top:50%;width:4px;height:22px;margin-top:-11px;border-radius:0 4px 4px 0;background:linear-gradient(180deg,#8b7bff,#5b6cff);box-shadow:0 0 12px #8b7bffaa;opacity:0;transform:scaleY(.3);transition:opacity .2s ease,transform .2s ease;pointer-events:none}.om-rail-item.om-rail-on::before{opacity:1;transform:scaleY(1)}@media (prefers-reduced-motion:reduce){.om-rail-item::before{transition:none}}.om-ib{position:relative;width:34px;height:34px;display:grid;place-items:center;border:0;border-radius:10px;background:transparent;color:#c5cbe0;padding:0;transition:background .15s,color .15s}.om-ib:hover{background:#ffffff12;color:#f7f8fc}.om-ib:focus-visible{outline:2px solid #c5cbe0;outline-offset:2px}.om-ib[data-tip]:hover::after,.om-ib[data-tip]:focus-visible::after{content:attr(data-tip);position:absolute;top:calc(100% + 6px);left:50%;transform:translateX(-50%);white-space:nowrap;padding:4px 8px;border-radius:7px;background:#1c2444;border:1px solid #2e3860;color:#f7f8fc;font-size:12px;font-weight:500;line-height:1.4;z-index:30;pointer-events:none}.om *{box-sizing:border-box}.om button,.om input,.om select{font:inherit;color:inherit}.om button{cursor:pointer}.om-card{transition:border-color .15s,transform .15s}.om-card:hover{border-color:#4a5688!important;transform:translateY(-1px)}.om-b:hover{filter:brightness(1.12)}.om-row:hover{background:#ffffff08}.om-n{font-variant-numeric:tabular-nums}@keyframes om-pulse{0%,100%{opacity:1}50%{opacity:.3}}.om-pulse{animation:om-pulse 1.6s ease-in-out infinite}@keyframes om-shim{0%{background-position:-300px 0}100%{background-position:300px 0}}.om-skel{background:linear-gradient(90deg,#111832 25%,#18203d 50%,#111832 75%);background-size:600px 100%;animation:om-shim 1.4s linear infinite;border-radius:12px}.om input::placeholder{color:#b4bcd6;opacity:1}.om :focus-visible{outline:2px solid #a3a9c2;outline-offset:2px}.om{color-scheme:dark;background-color:#070a16;color:#f7f8fc}.om input,.om select,.om button{color-scheme:dark}.om select option{background:#151c36;color:#f7f8fc}.om-list{background:#151c36;color:#f7f8fc;overflow:visible;container-type:inline-size}.om-tr{display:grid;column-gap:12px;grid-template-columns:minmax(0,2.1fr) minmax(176px,1.6fr) minmax(0,1.25fr) 104px 100px 76px 64px 222px;align-items:center;padding:0 14px 0 16px;position:relative}.om-th{height:40px;font-size:11.5px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#b4bcd6;border-bottom:1px solid #2e3860;white-space:nowrap}.om-th>span{overflow:visible;white-space:nowrap}.om-th>.om-c-num{justify-content:flex-end;display:flex}.om-row{min-height:64px;border-bottom:1px solid #2e3860;background:#151c36;cursor:pointer}.om-row:last-child{border-bottom:0}.om-td{display:flex;align-items:center;min-width:0;white-space:nowrap;color:#f7f8fc}.om-c-proj{gap:12px}.om-row>.om-td:nth-child(3){overflow:hidden}.om-row>.om-td:nth-child(3)>span{max-width:100%;min-width:0;overflow:hidden}.om-row>.om-td:nth-child(3)>span>span:last-child{overflow:hidden;text-overflow:ellipsis}.om-ell{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}.om-c-proj>div{min-width:0}.om-c-num{justify-content:flex-end;text-align:right}.om-c-team{justify-content:flex-start}.om-c-act{justify-content:flex-end;gap:6px}.om-c-act .om-b{height:32px;padding:0 11px;font-size:12.5px}.om-cta{justify-content:center}.om-list .om-c-act .om-cta{min-width:184px!important;padding:0 8px!important;gap:5px!important;font-size:12px!important;position:relative;padding-left:24px!important;padding-right:24px!important}.om-list .om-c-act .om-cta>svg{position:absolute;right:8px;top:50%;transform:translateY(-50%)}.om-live-dot{width:8px;height:8px;border-radius:4px;background:#60a5fa;flex:none;display:inline-block}.om-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}@container (max-width:1040px){.om-tr{grid-template-columns:minmax(0,2fr) minmax(176px,1.6fr) 104px 100px 76px 222px;column-gap:10px}.om-c-sprint,.om-c-team,.om-th>.om-c-sprint,.om-th>.om-c-team{display:none!important}}@container (max-width:760px){.om-tr{grid-template-columns:minmax(0,1.5fr) minmax(0,1.3fr) 80px 218px}.om-c-open,.om-c-cost,.om-th>.om-c-open,.om-th>.om-c-cost{display:none!important}.om-td:nth-child(3)>span{max-width:100%;overflow:hidden}.om-td:nth-child(3)>span{text-overflow:ellipsis}}@container (max-width:500px){.om-tr{grid-template-columns:minmax(0,1fr) 218px}.om-row>.om-td:nth-child(3),.om-c-wait,.om-th>.om-c-wait{display:none!important}.om-th{display:none}}.om-dec{position:relative}.om-dec-top{display:grid;grid-template-columns:52px minmax(0,1.6fr) 100px minmax(0,1.4fr) 72px 24px;align-items:center;column-gap:12px;padding:11px 18px;min-height:56px;cursor:pointer;transition:background .15s ease;outline:none}.om-dec-top:hover{background:#ffffff0d}.om-dec-top:focus-visible{outline:2px solid #a3a9c2;outline-offset:-2px;border-radius:6px}.om-dec-proj{display:flex;min-width:0}.om-dec-chev{display:grid;place-items:center;width:24px;height:24px;color:#b4bcd6;justify-self:end}.om-dec-top:hover .om-dec-chev,.om-dec-top:focus-visible .om-dec-chev{color:#f7f8fc}.om-dec-open>.om-dec-top{background:#f5a52414}.om-dec-open>.om-dec-top:hover{background:#f5a5241f}.om-dec-open>.om-dec-top .om-dec-chev{color:#f5c46a}.om-dec-open::before{content:'';position:absolute;left:0;top:0;bottom:0;width:3px;background:#f5a524}.om-dec-detail{padding:8px 18px;min-height:52px;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;background:#f5a5240a}@container (max-width:720px){.om-dec-top{grid-template-columns:52px minmax(0,1fr) 72px 24px}.om-dec-title{grid-column:2}.om-dec-proj{grid-column:2;grid-row:2;justify-self:start}.om-dec-phase{grid-column:3;grid-row:2}.om-dec-age{grid-column:3;grid-row:1}.om-dec-chev{grid-column:4;grid-row:1 / span 2}}.om-filters{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 12px}.om-filters>[role=tablist]{flex:0 1 auto}.om-tools{display:flex;flex-wrap:nowrap;align-items:center;justify-content:flex-end;gap:8px;flex:1 1 440px;min-width:0;margin-left:auto}.om input.om-ctl,.om select.om-ctl,.om .om-ctl{appearance:none!important;-webkit-appearance:none!important;color-scheme:dark!important;background-color:#151c36!important;color:#f7f8fc!important;border:1px solid #2e3860!important;border-radius:10px!important;height:36px!important;min-height:36px!important;font-size:13px!important;line-height:34px!important;box-shadow:none!important;outline-offset:2px}.om input.om-ctl{padding:0 12px!important}.om input.om-ctl::placeholder{color:#b4bcd6!important;opacity:1!important}.om select.om-ctl{padding:0 30px 0 12px!important;background-image:url('data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'><path d='M3 4.5l3 3 3-3' fill='none' stroke='%23c5cbe0' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/></svg>')!important;background-repeat:no-repeat!important;background-position:right 10px center!important;background-size:12px 12px!important;cursor:pointer}.om select.om-ctl option,.om select option{background-color:#151c36!important;color:#f7f8fc!important}.om .om-ctl:focus-visible{outline:2px solid #a3a9c2!important}.om input.om-pal{appearance:none!important;color-scheme:dark!important;background-color:#1a2240!important;color:#f7f8fc!important}.om input.om-pal::placeholder{color:#b4bcd6!important;opacity:1!important}.om .om-viewtoggle{display:inline-flex;flex:none;height:36px;border:1px solid #2e3860;border-radius:10px;overflow:hidden;background:#151c36}.om .om-viewtoggle>button{width:38px;height:34px!important;border:0!important;border-radius:0!important;display:grid;place-items:center}.om-tools{flex-wrap:nowrap!important}.om-tools>.om-search{flex:0 1 240px;min-width:96px;max-width:240px}.om-filters>[role=tablist]{align-items:center}.om .om-filters [role=tab]{height:36px!important}.om-cq{container-type:inline-size}.om-layout{display:grid;grid-template-columns:minmax(0,1fr);align-items:stretch;gap:20px}.om-layout.om-has-side{grid-template-columns:minmax(0,1fr) 250px}.om-layout>.om-side{min-width:0;min-height:0;display:flex;position:relative}.om-layout>.om-side>aside{position:absolute;inset:0;width:100%;display:flex;flex-direction:column;gap:16px;overflow-y:auto;overflow-x:hidden}.om-side .om-grow{flex:1 0 auto;min-height:0;display:flex;flex-direction:column;overflow:hidden}.om-side .om-grow>.om-scroll{flex:1 1 auto;min-height:0;overflow:auto}.om-side .om-fixed{flex:none}@container (max-width:900px){.om-layout.om-has-side{grid-template-columns:minmax(0,1fr)}.om-layout>.om-side>aside{position:static;height:auto;flex-direction:row;flex-wrap:wrap;overflow:visible}.om-side .om-grow{flex:1 1 240px;min-height:auto;overflow:visible}.om-side .om-fixed{flex:1 1 240px}}@media (prefers-reduced-motion:reduce){.om-pulse,.om-skel{animation:none}.om-card{transition:none}}";
const LOGO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAQ8AAAA8CAYAAAB4tj+JAAAg9UlEQVR42u1daZRcVbX+TlV1ZoaAAZIACZMoRJHBgVEQFGRSkMkwCDgBivoMBhFhifLAAUHBpQj4wKAIMonIjAgKURQCERKGABEEDAkhZOx0d1V978f9tr37eG4N3Z2hY521alV1dd17z7D3d/Z8gFZrtVbrcyMZovftSe7mv1vTWqG17K3Wan1vIQSS3ATAISR/AuABAF0tPmu1VluJu/dA67NebSQvJrmc3e13JHfV71oA0mqt1s+MVyBZHKjMRbKo9yMcaJT1Iskj/e9ardVarf+Yby33ef0BLHXMcMBBkhWSXST3aoFHq7Va/zJckeQu2rGHk7yR5MEDidFIlvQ+MQEcJDmb5OCBqpK1WqutlnYNkruRfIDkfSQfFbP9mOSIgaLCCAQHkZxJsupAo0vvVxhQtla+1Vqtf4BjLZJ/Zs9WJjmP5JiBsFM7W8cBkbRhn8sk922pLK3Wav3LcCc4wKiQ7NTOfY/+XxgAYyno/U71PaWyDMoDQlPfWlTRaq3WuK1jCMm/54j5k7wtYQCA4E7ROKpuLN/LG4sHDXmbAslSC0xardVqM9yR0Q5d1ftCkhtGDBWcO9e/vIu3pPdi4jcrZHd3htKLHPhV3fubJMenpCinum1A8oPu+41a4NFqrZYvdRRIPhh5Jmyn/vWKtA/0tyokCWqmA0KvulyaAxwGoLuQfILkMpIPk/wmybUHgq3Ht1KLtFttRYIGgACgDUAZwD4AdgVQBWAgUdD/fqC/qyTbAAwSfQ4FsA6AMQDWBjBa34/T/5bot2UA0wHM1/OWAngdwBwACwAMVn86AXSFEKq9laBCCBUA7wfwNo2l4Ma0DMAdbux+LkhyIwDXAdhY/3qPXuuRPFXXsAUerbamgEDBiDqP6RyzBPfbihihQ7+ZbD937wUAbwI4UNGYawNYS+8lAMMArA9gIwBDIppdCuBRMWxVv4WYeLn+/xqApwDMBfAigOHqSwXAYgBB/Wy2fdoxetkB4WsAHleuiweBQgihQvIbAo4ugVynwO9ZXVPUWFb71tKxWq2W1FCIGcvtvB5YCiGEcuIegyUhbA1gDwCTcuiODdJiOQIe2+2XSLp4HsBUAP8A8LKkjoW6rkMvz7RBDN8RQmAjIBpCqCoB7ikHVn4MMwDsBKDT7umuGwNglkAwuP5PA/BeANXeSkQtyaPVVhfgMICo6O+tAKwHYH4I4TkPICL2qn63JYB3AngXgO0AbAtgUzFrvU2METD4ZpJPKQE6HQBmS3oZrmdvBGCeXq8KWJbpN1WpM+sAWGTPEggWQwhdNfpp6smBelbFqV+mvlwTQuiQUbUcXXewAKccjeXcEEJ5oMWDtMCj1ZLShuwORwI4RTtpG4CXSR4VQnhIzEGBxLEA9gKwTQ5QGMDk0ZtJEXTSQIgkji6pGQYKsyVpPAOgXdLHIqkqi6S2LAdQ9lJRZJAMAkDTMOrt+vb/QyMJytSv+bJn5N1rNweMBiDXhBBujiW6NUptMcLKuYa19OEmDGtNX2qLvyKYqD/GmjM2Ntvn1H36U8Q14tVzDgdwpqQIRDtrBcCnQghXyUPwKIAt3e8qDgT8K48ZU16QhQBekfrxrFSBZyRFvB5CWNibNe0LnTjVYysAj0uCYDTWX4YQjomfZX+T/BuAHQWERl/baoyFgQYeDRFVo+KU872HVdDHPgfZNJMa7pK7whqwxm1635bkb6KQ8YqLxfCfP6xrvuwySKvu2qq7vl57jeRDJC8neTLJXUmOrkV3jtaKiTiPfo/vcLEdp0Wu5qqL8TjM6CgB/CA5PRr3LU5lGnCtVGtx0G0xB8kNAGwv49doZNZws2bPQmZhfinPsFZnYTZoQC/O27le93pqb8Q/21XcWEcD2AHA25G5CIdrrP8C8AKAaSGE2c4mkPtMksMAjIx31hDCkib7uL4MbV4Ceq0vu5VJMyGELpITAfwQwFs0ruD0eS+pVkQ355G8N4RwoQyBpzoDYDHnei+dFAFMAfA9AK+EEBbUoEOvHrC/pa4Gm83zwZGdxtoTAP6Qo7IUpabcBmArZC7lnwG43Vy4a5S04T7vR/I6kvPr7B5LSN5N8jiH0sUGiBcKHGrXPdqbeC0l+bzSuY9x6c/FXo71oyRvVYRgrbaM5O9rjdV9f5T6ulivdpL/43/TSP80xnZ3jzdl9e/VzuWvIXleJG3ErRp9X1ES2zDt8kNdwJS1+Up+mx7t0P5+EyJJruQiRkMfALHPaquXXlwey1aiUT8GG9N389YiSgjcpdn1iuamtCIMq/G8eSmu4Xl2xLodybsigjDxNH7FBDfNQm8b6YBLya6yb20Gyf0bBRA31ve6yMdmx/poquCLA49j3P1MhP9KL8Djd1FYdyfJcb0BD8cMw0he70AjNf9+vO1SMUjyGhuDiuHsQfJzyjLd3gr7kLw/p9bFdF1XzGO4ZoAg/n1vQMRUoYQqa2rdSVHWbIf+fsmVGyzWA2s3b6GZzS3R19BXYMwBqcGJZw1W+YG0WugI9bPaXf1EeWaquISgsvuuHBHbebUG6sDj4Sg3wD531nl1uWd2ueeeUmfigxvrl9215SbH6p95erwI+ny0ru902aOTewEet7j7VMXImzULHg44RpOc6kChlrTxKskvkRxHck+Sj5DcsB6Dk3xPYlOwOft63hz0Zmd2nzdrNrEuVXOD5LqRdBacPagi4DAa+AnJoXmglbhPaAYMlffyNdUH+S7J9zUDkjXAoiAAH0RypNZ0HZJvJbmzNoHNSI7RfLTlSRxG7Ocmdp1ygzt/OQIckrzSIXioAR7NPCfvuR68PppnvHIMeUGCUcq9eKbtphcIoQsReNCBEUl+tRfg8duI+ZbnJV81ABwbknxMDJACDm8Y/ZVCqu0e25AcmWDaglM5LBX9B1Gfq67vb83ZkYM3gtcbnxvTFiS/TfJE/T2W5Lr1GCxi7K1IXkrySZJzpIp9XxLaCJL/SqhgS0ieUENlsf5tSvItUvEKTYDhF0nOTazRVT7lP/EqxJKUQGIdkmvrNZ7kOwQWewowDiA5yUmR4/M24ZIz+JVJfkkuurIzfJkRrB3A7QDukYF0qQx4myDz8R8iw6D31XcBOJ7kvBDC5ChwplbrBHAlMt99Af8ZRGR9GgtgF2ThvnT9JYBLSd4HYHHkOrM4hrOQRTx2aR78WBcDuBXA75HFEyyV0XQcgA8AOAjAutEzK7rfNSGEaXWAoT88AVVnxGvUVVkVEFyP7hDp4TnGzC4Ak0IIlzigq4YQZqZcnxYspu8rMhQfYnMerdsjIYRnrU8Jd+gkZOHfz5A8MoSwvJarVX27Tm7QRQKmmSGEKXWM2fa8ITL4fhlZgJm1DWU03xHATwCMcutX1ftsZFGtte5/KoDJAK4OIXytluvYjNiq7Xqu5mFIxDcFAJ8AMJzkMUjn6jDagDaWMXyo+r0JgD2RBdC9JB6w+JiXkQXftckxku6v29l2S6gOhq6/ILl1HeIcS/LCSOw13ZwkD0/YBWyXmRrtUAu1oI0wxVokz4n0abvPZyKpysa6T5RK7cd6hakDNZ65MclLIltGleSxfheuIXl8rR8kj2WNGkzdPI/QfZ6V4TVuXa6QzV4p93UDqko8x9WEtPYFr9p51VYShG9PkNw+R0qxZ31Sv+1w1/1RalaxliohieDBhHu6Eklmy6KxGK39sk7Rn2+5a56Rcfookwzy3P8kv07yjUg19+rzIqmPE3TtUKkeG4gXt5Uk8XFl7V5L8l4ZsWfoHi+T/LVKC5wlaeNw2QC3FG+FekaioRqYN5zZ+2cS8RSxf90DwkfcRFcdY82R3hQSp2vF4LFIDGrGuFLeyz33kkh1qZK8KyLMglKpZ+WkUp9YZ6ylaKwTHWEcHhFlLfA4ox/Ao71Rg6mr8H08yTtILqjB2HeQ3LjR/tXo74U5dTvmkxyVEM/tussdEHiby+iYdrSea4kJPIh3+vWMx+HWaBMxIJ0tiQ3EppQdfU9OqD92/3cljOUUWKXAw647kOQLNZwIRuOdUrGmkLxJDo6pJP8pT2R7zliWyFTwO70ukGH/vZrnIc0s+GcjwrRF+5SzDDdEoPq8f2R/sPueGTFWLfDYqBGDkGPscSI4X9npJZsI17dTcsb6Sftdk2M9huTHYyKtAx6T+wk8Nm0QPEoiikNJvphgEJuDy9zzir0ADlvP4SSfzpEGr01IoAbu4zQuv/FUSL4S17tw83tGImirIrvK1imDpd4HOwNoV2IulgvITpNbuhrZbCgQ3r+Gp+20qLqY0cBfYm+Lm4PxbiOvJGwsTzXgmXxD0uNjstu87H7/Jsm/6YCqU0nuLhvYkATNhbrRhVFZOJu8n3uma4KATIT730SU4mzt/LEfPaW2NAoewY1jdkQAr3ujmQxGzybGelUvx1qs5YqrAR6nr2TwMCPunQlmsc8/8P79vsQHkfyAW/Nq5KE4MqGy2HXnJwCnSvLiaE6N0UaJsb2B18ZzdUpNdtf+X8JAXnaSgY9BeSkyrFsc0GMKV/dSgy+3OCsaj93/s4nNxq7/SaJfdv1XtdE/EQFlRdL+IkkcHRGYLNKYvinzxHpSYYdGxtTm3L/yzzPS/RfJPdM0ITm9bYTEzVhs+1Ds53aVtPsCHkOEsH7i59qO5ew6jAj7TbnCesU0eeH7dcDjTI1/SC2VzHzuer+1NzYPx5gH19hlf57nEWtyLkqRylKOQGpmgtkKzma2MAE4jONoEt6yeId+XSpJiKQOu+47NebiPhdsWJJ9IpZIzF40xUm2IXrGvjlq2wIXAxNfs7/b1GIwvEi/GUXyWBdvk1JLFssz9ISCCyeTnCB7SCme/96ueQlZdSc4L0UJwM0hhFd7E+qtBKAQQlhCcgqA0124bgCwL4C7I49D6IM3oqjCLtsgC5v3tSHmA1jqxvEBdGdw2vhvCCHMIVlK1aRoYLy9CQ9fpmc18ryyFrmztzyt989Hc2Oej6kATpbEyOxRtGI+bHIuLK18T7eO9sxFyOpWvBB5WSxd/SRZ9i3b1JLmngLwoM21PBgVku+U14vOm2Oh85eHEP7p6dddtzuA09Czmpl9fhHAYUqpHxRC6FSBorJ7xjJ5qKoAXqjhCTo48hDauB4MIcx3npggL9VwAN9382EenRKAvwM4QzQ6D8DVuu7nrv8FAH8BcBmAmcjSRuaGEJbV8LyFvoT5lwC8O8G0N/UxzNcI8FaBR8ER0fZuob3bEZErqk0oGaKKTD2eYwyvCk2W9WnPelwEM1jfb+/GaO93rMTkNiPAo7QDF1A/Ddx+s0N0j2bcs20ANk8w9OsADk0RmNudCmigSI0xg1yA2yQ2gcUA/qj1KAEoq39lkusAOCwCAlvzq5V744GgTWA4Cj1zTIpa54cS0aaU+/jbEYPaXHQAOCKE8IYDjncA2DnqV0EuzHa5ae27inNTrwXgw+iZUWyff+GytqvIaoiU5XJ9m3OV2zPnAvikQMpiX6rI8qzs2QZu/wghXJmQzI3/GEL496bQ12z0UkRUxnxPJsqoNRWDoOtf1CQPdWAxznZ5S77L2S3nNyIJSL05X7tQ1RFQAHBtBFTj3VgtWWmG+lpdieBhdSt702JirCsFavzL3G5mfXkVwMdJLhSRdmnHmq9dqxPdhX6SlcUSILcHgMHoWSinrHiCqdFmYcw7BsBm0XgsTugWtyFZ2YCDRbcjHPPb7jsLwF8j+jWpY7LignzfTDr4Qgjhr2JOG+PJiudpc78z0FmiZ8VzUAGwt2jNxyWVFE9xj/pmz7AyCCfiP4shdQK4KITwiAOmoovXgesPAGwhYK16sGgmHqhZ8Bgci9SaGKDv2X5vSlwdGj2zUIMhoD79iOQyJ8KmiHUMsgIrIx3xmHj4OIDbtCOaOB0HRHWIqPtjrM20CpqvU1mKmIsN9tmuuRzAxW4XArJ6HRclrlkOYA7JpwE8IIJ/VISep8raPT8c9c929WeQ1a1AQmX5kNbc1s6Y+/4QwkzTz8U84yQtj3NM7Z//5xDC3Eg0r7jMX0ZBawWpOZdZgSP9fg8AB+gZ9juvOs4B8HSO5LwfujOQ/ZrdIMnGVBZbi3coEA0u6LAA4I8Arne1XLzKvW1iDZYAqLhxr1CaLmHl1zENNQjPWhuAE5pkxqIjvuUATkyUdmOd566sVkR+unr/TraINIRwCcm5AH6hOepCz0jJ4CSyIdo5x4sRzif5RwDnhRDuyil2Y1Glu7sxWmuXCtkZgY+9T8zZRKZ4sVu76lECjy3Rs5iQXfNX9/yys4kdhKyUolcLgqSBc1xqPF3E6eiIRirIihVDEusbrtCPn4M9IgAtCXiuifpalEp2mO+vxrQEwM2mGrl1rKqExYcjnqoCmL6ygMOQf2n03VBk1avRD8AyElmtSESEVGmAibtqvMzYWHE7iS3SAgAfCSE8ZkYyZ9iMdfvBMtJhJYNoWQDX4V7t6l+7Xsvdqx19qKgtgiqGEK6TirdYAF0SM7Q5ibCi/nWiu2AwxRB3ym0aIit9wUkyYxPSwBIADydsJCT5NtlzGOn6CwDcJyawCueHSNLcK2EfKWj+/hw920T3gxwz0635JSGEVwzsJBWdJON6WwSEHY5OZkRjt/ddkIW0M1ItH5HhEzKQFgQcGyGriYpIKpwF4CH1JwbVvWQf8XzcKePySqPlkjppgzVr9XYkn2/QoJcEJdkQJmgX82DxD9PdIv0bCemj2XYLgNNDCM9EBjb7PBtZgVwbaxuAd5J8rg9jbRY0SgAuQJYrUXIAGBO1t0OVkeX67OPWqGmvEMm2EMLZSqc/RaLyKO3Iw7VWxRzJ0Pp5KoBSCOEUraEXzXdwO7Qv4jMPwJORiG/z/UGNx3tZilI/XlWfu0huB+BoAO9Dz3NS4Bh1tlclnI1kc4GBB4Kg315pIKjf7gLgfzQnjIz9RUeXM3Om+j2uT0VH+/eZ4VeAZnaLdyM7WiJm+hluLHRemWEAjhPoEz3zvp5cmeJzSTvCwRFaHxFCuLEPBlMT5Q6JdwEAjyUmKqVOzEO3K9NXktogIpoCsspMnwghTI/AIlaVpgP4aPTMQ/o41t60N3zVtQY9J0sT6l9oclG6tOM9DeALNleSvoYhSwQbiazi+VhJEnsKYApOIjyZ5E0hhHuNGfS/9yX61yUD5rxInLb3XXO6+xs39mEAztJm9BZ0JzPG9POI3KzG8OZpmuSM9n6jukluUwOo9ZAlsI11IPgigC3c3yVnw0FkFE2Nx9boXme8NYnjFGRJaGMT45+usRSdobRCcl9JX4h44DZk9WRXmjpeQhZz8S0nMhLAwSqj/3yzsR5aONPLDo/E0aDnIULNakLM3VmW/xCh+H4AbnCEUJXl3XzmpUT5fLvv7wF8Az0zdT+iYKtXnLsRTY632YODBum6RrKMi5F3oJ79qCEbiKko6vcCvV5JjG8EgLucl8IYc5IxhJMkd0pIkkuRxXd4bwTcer09EtmLyNyQf3Ci/XeQnWuyYeTxiFts7xiEzG38lsS8zQVws3PjDhJA7eP6P1U2kS0iNcROovu3VKDNcj0Ab3XPqTqv1iPm+dKzLhcAzYukGxvb9IjGqGjpSeiOh6EDs+sNOFdWicaCFvZRtyhVia8XaZdoNgKtqM5/R24uX1J/FoAHTQRzTB2rLVUAi0IIS0MIS/Ruf9+IrPalV3vWkjGq5Iiyx/303V+kF3rQGgHgO+pzUxGW5jaz4KVmMMdS2HV97gvdMRZswNDcMICEEMpm6IvrPyiy0jxkm6PnsYoGvO8lOdKB5mhk7lagZ+zFiwD+5vvrJJC10TPN3dpTAF4S0B0P4DPodpkukv0AEf1UkNUR9RvTgbpmm4S09rSJ+QoJmCx1YLi775TITmYAvlAMG4P4puhO6fdu8XtDCEu1sVUBXC016pXIPmJz/FI0ZwYIkyTdMVqLm6NNeaU069QPEzv8gSTP1i5eaKAeaUHxG11KMjve7ZiGpj9U7ECxjjU4AChFuQjBpYdPclKJ2RImADhbxFyMmIV6ZlnuSn9aVwVZrMOpGmuxibFWlEV8rAh9wJ2DY0FDHqwEbu0k34Wshst6CQZf1zE+tDsPcWttYDob3cFUTBisK5FnAgCek2dmVwA/0vfmZr/NMUp8zMMCCzwT4Gwlr8yYBKg9C53qRvLTAL6mcfo6HXcKrBB5h5ajp9vW5mUjdMee+O/vdlLUxQCOkDQyHsD9DqC8CmTxHxZENgnAGZF3yRwePw0hvLmyvCzesFlAVkjlcfT0sVfkwvpmCKFiZ3pERWrts1UfL5M8CcAV6HnOR0mL9TM9r9KA+G1WcjoCr0hFeF2Gu0IEAmeQ3NEFoPlm0sFV2tnisV5M8jTtyBVXGavWWI+WCjWF5MSc56I/1I0cqaO/z6sp2DyTPFBMOhbp81WWIIvjsba1I3zPBNOQpQikCHt5tLPbTv24cpJudIZcs7dc6LwKKWmVJM9FFnS1qfpZTjzjaQH+RGRRp0PRM3jtl/LCLEis2SD0jF2ytl60LrYJTdOzzhLdViQtPy7v0MvRvI2wDVaA80UZ2QuRVBMA/BjAA6vkCBCXlLO9q6EQZwHeTXK3OveZQPKaRJKdZUbu5vQ3u8YSg/6SSIzb0P8mepYl99yYKAX4uCusG3LGului+rVd/1uSOzYw1imJEoYnuPNDVptiQA08w4dyjyR5uquWX86pZXG/fm9Z1N+OMmGpDM8PptbdSZJTo9KVVdVLvSdRWvJCXb9DIlW9S0W7f+pqgJylBLmZiQTNfZX0tjjKUKVqaYxXH49x3y9xafEj3VhsrT+WKCb9uurlnBfN500kx+q6s6JiRu1KTN2I5I8SpSGNBua4BNJVc/aLI9DjEszoiechpfUerYIlR4rQbnMD8lmE9p237CMBHg83CR6mn28YpWTb9eeknheN9XPumZVETYh7lP06URmpR2mst7tiM6k52jpiqhUJHhv3hXAi0Bgs5rvKjatSo9rYftE4f5UAj3kkd0710Y3rG4m5X5IA5qlW/1Pp409FZRXKrtZnp34/UdLiFRF9VJQ9y8Rm10HyONfPd7v1Xqr35+UQ6JGVKoZfGM3dP6O6IZa1vo/Ng+qJPh1V3psm4MmrvdLh6sis2kOjHHp+MUEo5QaPRSgnUp3PzmOUGuBRtxiQI76jooWxnWqnGgBiY/1qzlgbLYAcF3qZ6Ow0pdUdPKwPqsZ1IMk/uOpTqfU2wv6xYxzr300JSeGveZtAdBZKV4LGKm6sr5DcQb+3IkzHOyby13Xo2oUWKqAT6Jhzql01Ys5zBaRGm8Nc/Qw7V2hBorSAzcMNUTUzJubldCe12HVbu0JNcb2VOE1/OskDVgvgSBDqxxyKVxPHDcRHHnS5xa44lP5kHgNH4PFnVyymYjU2aoFHBAK3OuI2AplW6+AaN9YjnYhejcZSb6y2mC+T3DsiJuvbRDc2G9+ZvQCPW6I5WtpoMaCc+w5SNe/NJXFOU62K5Qng8CB5ndl+ooJOP0r89to6G4DN1WWOwbrcOpr0Es+t1fm8NmJOL1mcGK3DpY5Gym5dfTX6C3ytDTf3X3HA9IY+Hx+tj/Vp74jxy67yGFVRfnDOoVKbSLLNaxWSP5ZLePU7ptJNxqYqfJzSeWsdgkRNwIRawBGBx7SEaDymAfAwAt5E0krcvlkHvGysm5G8uhdjrUjMHxODgSPa4xL9OqcX4HFn4j7jmyUigcZw6fR7iKnmakftrHMMw2+Vbo4E4V+WOHbjurhebbz+WsMROUwzPSVBRu7lc11NVqq47+ERfZgL+ooaZfvOjmururG9VWDtVaorErYc+/1JieMSOnSkQVstSUyfD1Kls1kCzxlSsz6vgLnV93zbaKF2EFrOqlMY9gUR4u6p+9QBj+t1/6f0Pr1RQ1BUQft53eNZd78tat0nGuv2JH+o67pqoP+z2ml3zBtrVMHL+jVT157UyPxE9/mprp0h/Xi6A61CA/cpyWYwTLr5l3WvpTIaVmsc+lRWPc+hCVtJyfXP7+xk96lyoUG7y26yRX1FxudBDdKA1Wfdx1UBCzHYOKn6Nxr7NNHs3rWYWsBzdaS6PcXu4zZThZy30L3v1ya8R2rMCTD191pfwLVW3pytUjd/nUX9d6UhTe6WiqBbV66mJQqYmSXf/PLUtQ0ySIjctM2eSWJZl4wCgkIIoaOei9KCp9zfW8j9uJ7GugzAG4oKfM4VISoqkIs15rEUufCqzfrj3Rw1fNizm5dB6D5T50BkdSrehe4ozDjC0QfuPY8s8vLXrpKXP2vFarOcDeAcdBemKSCLQD0shLCwzrkrtf5XM2IyFQGduiZBzwW5Q7tq9cNlsm6NLEV+FLojbQ8KIdweV6HLi8pm9+HxbGTDSI0LvajwtiqlkEKjwU959TxXUj/DKhhrYYCs38Ykj9BZJrFbsst51zqj8vy3ecmtju3oUCfal93u3NCRmM512/Rh1+7autckjgop1Kvj6dSR2Dj/QKziJCSWQm9pJQ6SxEBtke5Yiha5wL4Vzv2P4/JWg/v021j7o0/N3MepKOsqJuULEtG9zWaZDNNxpe15imH5hPJaGj3ucZTzCPkC1JusTqJ2norQCD1ErmU7DOpKZ4cYuAzeav+9LcpNGSoj5ATF5TzjwOGfApLnJWlUxAhzFOi1eVSSvxF7ijHWCZELtEslA7GqJNIVsHkOiQyvy2Tc3G4gSKL92UotthvwoBEsN8V914WsVscX0X1e7KPIksGsilk7sizYx5AllP0phDA1oV9XG+sGA7K8kz8hqybWKXvKfiRvx6qr2tY/xsHMdgQVIv4cstD8kzTGl5Al4I0n+S9kOTOVNZ32WmLWmgEgQ5Alfw0VaBwK4P3IkroeRpbktUgM/DIyI+hgZLVRHkJW7LjD1eZgLwy6ZljcE1lCmVUmWwzg6yqDGAaMsa8OWOvz/gLgHZFltt6GzIHQNdDH2QKPNVziQJY01oYscewgdFcFA4AXkKWuB3SXPLSCQv9C5kFa4Bihz3UgHICcD+CryBLZ2pDVpjgshPDcmgIgkOfGebQ2RVbno+O/QepotQFm04iI106930AJVJuSXEcxD+vrfZi7Zpi3ZSSYob/sAkE5R/c7z8QTisMZ3Z/PW03sIK0NuNUGFpC44Kyh0TGCJWUV+zDrFPCEFclQJHdSIqV5Xb4hA25pTWK4FT2frdZq/c2cRZdL4SMSB8kbUIzjVVYmcTuG2kSJYvNJniLJqNhaxZbNo9VWI0BZ3ewIrk7qIGTRrKORlYGcg+4TBZORlK3Waq3WajGgDHMRqS17wQBv/w+U0lA5lnTkgAAAAABJRU5ErkJggg==";
function OrchMark({ size = 38 }: { size?: number }) {
  return (
    <svg width={size} height={size} aria-hidden="true" style={{ display: "block" }} xmlns="http://www.w3.org/2000/svg" viewBox="100 100 824 824">
      <defs>
        <linearGradient id="orchm-bg" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#0c1434"/>
          <stop offset="0.5" stopColor="#18245a"/>
          <stop offset="1" stopColor="#3f2878"/>
        </linearGradient>
        <radialGradient id="orchm-glow" cx="0.3" cy="0.5" r="0.6">
          <stop offset="0" stopColor="#3b5bdb" stopOpacity="0.22"/>
          <stop offset="1" stopColor="#3b5bdb" stopOpacity="0"/>
        </radialGradient>
        <linearGradient id="orchm-sheen" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.10"/>
          <stop offset="0.4" stopColor="#ffffff" stopOpacity="0"/>
        </linearGradient>
        <filter id="orchm-shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="18" stdDeviation="22" floodColor="#000" floodOpacity="0.45"/></filter>
        <filter id="orchm-soft" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="16"/></filter>
        <filter id="orchm-halo" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="7"/></filter>
        <clipPath id="orchm-sq"><rect x="100" y="100" width="824" height="824" rx="186"/></clipPath>
      </defs>
      <g>
        <rect x="100" y="100" width="824" height="824" rx="186" fill="url(#orchm-bg)"/>
      </g>
      <g clipPath="url(#orchm-sq)">
        <rect x="100" y="100" width="824" height="824" fill="url(#orchm-glow)"/>
        <g fill="none" stroke="#8ea2ff" strokeOpacity="0.28" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M100 300 H190 L250 360 H290"/>
          <path d="M100 410 H170 L215 455"/>
          <path d="M100 560 H150 L200 610 V700 L240 740"/>
          <path d="M180 924 V820 L230 770 H300"/>
          <path d="M300 924 V860 L350 810 H420 L470 760"/>
          <path d="M330 100 V170 L380 220 V260"/>
          <path d="M430 100 V160 L470 200 H520"/>
          <path d="M560 100 V230 L610 280 H700 L740 240 V180"/>
          <path d="M924 210 L860 270 V330 L820 370"/>
          <path d="M924 420 H860 L800 480 H730"/>
          <path d="M924 600 H860 L800 660 H720 L680 700"/>
          <path d="M924 760 H850 L780 830 V924"/>
          <path d="M640 924 V870 L700 810 H770"/>
          <path d="M200 200 L270 270"/>
          <path d="M760 100 V180 L700 240"/>
          <path d="M830 520 L780 570 H700"/>
          <path d="M480 924 V880 L520 840 H600 L650 790"/>
        </g>
        <g fill="#8ea2ff" opacity="0.45" filter="url(#orchm-halo)">
          <circle cx="290" cy="360" r="21"/>
          <circle cx="215" cy="455" r="18"/>
          <circle cx="240" cy="740" r="21"/>
          <circle cx="300" cy="770" r="18"/>
          <circle cx="470" cy="760" r="18"/>
          <circle cx="380" cy="260" r="18"/>
          <circle cx="740" cy="180" r="18"/>
          <circle cx="820" cy="370" r="24"/>
          <circle cx="730" cy="480" r="18"/>
          <circle cx="680" cy="700" r="21"/>
          <circle cx="770" cy="810" r="21"/>
          <circle cx="270" cy="270" r="18"/>
          <circle cx="700" cy="240" r="24"/>
          <circle cx="700" cy="570" r="18"/>
          <circle cx="650" cy="790" r="18"/>
        </g>
        <g fill="#b4c2ff">
          <circle cx="290" cy="360" r="7"/>
          <circle cx="215" cy="455" r="6"/>
          <circle cx="240" cy="740" r="7"/>
          <circle cx="300" cy="770" r="6"/>
          <circle cx="470" cy="760" r="6"/>
          <circle cx="380" cy="260" r="6"/>
          <circle cx="520" cy="200" r="5"/>
          <circle cx="740" cy="180" r="6"/>
          <circle cx="820" cy="370" r="8"/>
          <circle cx="730" cy="480" r="6"/>
          <circle cx="680" cy="700" r="7"/>
          <circle cx="770" cy="810" r="7"/>
          <circle cx="270" cy="270" r="6"/>
          <circle cx="700" cy="240" r="8"/>
          <circle cx="700" cy="570" r="6"/>
          <circle cx="650" cy="790" r="6"/>
          <circle cx="610" cy="280" r="5"/>
          <circle cx="860" cy="270" r="5"/>
          <circle cx="150" cy="560" r="4"/>
          <circle cx="560" cy="230" r="5"/>
        </g>
        <rect x="100" y="100" width="824" height="824" fill="url(#orchm-sheen)"/>
      </g>
      <g>
        <circle cx="328" cy="426" r="7" fill="#5b6488"/>
        <circle cx="328" cy="598" r="7" fill="#5b6488"/>
        <circle cx="328" cy="340" r="64" fill="#f59e0b" opacity="0.5" filter="url(#orchm-soft)"/>
        <circle cx="328" cy="340" r="47" fill="#0e1636" stroke="#f5a524" strokeWidth="18"/>
        <rect x="440" y="308" width="280" height="64" rx="32" fill="#f4f4f7"/>
        <circle cx="328" cy="512" r="64" fill="#3b82f6" opacity="0.6" filter="url(#orchm-soft)"/>
        <circle cx="328" cy="512" r="56" fill="#4f8cff"/>
        <circle cx="328" cy="512" r="16" fill="#0b1026"/>
        <rect x="440" y="480" width="340" height="64" rx="32" fill="#c9cad4"/>
        <circle cx="328" cy="684" r="64" fill="#22c55e" opacity="0.45" filter="url(#orchm-soft)"/>
        <circle cx="328" cy="684" r="56" fill="#4ade80"/>
        <path d="M302 686 L321 705 L356 668" fill="none" stroke="#0b1a12" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round"/>
        <rect x="440" y="652" width="200" height="64" rx="32" fill="#8e8f9c"/>
      </g>
    </svg>
  );
}
function SplashMark({ size = 38 }: { size?: number }) {
  return (
    <svg width={size} height={size} aria-hidden="true" className="sp-mark" style={{ display: "block", overflow: "visible" }} xmlns="http://www.w3.org/2000/svg" viewBox="100 100 824 824">
      <defs>
        <linearGradient id="spm-bg" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#0c1434"/>
          <stop offset="0.5" stopColor="#18245a"/>
          <stop offset="1" stopColor="#3f2878"/>
        </linearGradient>
        <radialGradient id="spm-glow" cx="0.3" cy="0.5" r="0.6">
          <stop offset="0" stopColor="#3b5bdb" stopOpacity="0.22"/>
          <stop offset="1" stopColor="#3b5bdb" stopOpacity="0"/>
        </radialGradient>
        <linearGradient id="spm-sheen" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.10"/>
          <stop offset="0.4" stopColor="#ffffff" stopOpacity="0"/>
        </linearGradient>
        <filter id="spm-shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="18" stdDeviation="22" floodColor="#000" floodOpacity="0.45"/></filter>
        <filter id="spm-soft" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="16"/></filter>
        <filter id="spm-halo" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="7"/></filter>
        <clipPath id="spm-sq"><rect x="100" y="100" width="824" height="824" rx="186"/></clipPath>
      </defs>
      <g>
        <rect x="100" y="100" width="824" height="824" rx="186" fill="url(#spm-bg)"/>
      </g>
      <g clipPath="url(#spm-sq)">
        <rect x="100" y="100" width="824" height="824" fill="url(#spm-glow)"/>
        <g className="sp-tr" fill="none" stroke="#8ea2ff" strokeOpacity="0.28" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path pathLength={1} d="M100 300 H190 L250 360 H290"/>
          <path pathLength={1} d="M100 410 H170 L215 455"/>
          <path pathLength={1} d="M100 560 H150 L200 610 V700 L240 740"/>
          <path pathLength={1} d="M180 924 V820 L230 770 H300"/>
          <path pathLength={1} d="M300 924 V860 L350 810 H420 L470 760"/>
          <path pathLength={1} d="M330 100 V170 L380 220 V260"/>
          <path pathLength={1} d="M430 100 V160 L470 200 H520"/>
          <path pathLength={1} d="M560 100 V230 L610 280 H700 L740 240 V180"/>
          <path pathLength={1} d="M924 210 L860 270 V330 L820 370"/>
          <path pathLength={1} d="M924 420 H860 L800 480 H730"/>
          <path pathLength={1} d="M924 600 H860 L800 660 H720 L680 700"/>
          <path pathLength={1} d="M924 760 H850 L780 830 V924"/>
          <path pathLength={1} d="M640 924 V870 L700 810 H770"/>
          <path pathLength={1} d="M200 200 L270 270"/>
          <path pathLength={1} d="M760 100 V180 L700 240"/>
          <path pathLength={1} d="M830 520 L780 570 H700"/>
          <path pathLength={1} d="M480 924 V880 L520 840 H600 L650 790"/>
        </g>
        <g className="sp-halo" fill="#8ea2ff" opacity="0.45" filter="url(#spm-halo)">
          <circle cx="290" cy="360" r="21"/>
          <circle cx="215" cy="455" r="18"/>
          <circle cx="240" cy="740" r="21"/>
          <circle cx="300" cy="770" r="18"/>
          <circle cx="470" cy="760" r="18"/>
          <circle cx="380" cy="260" r="18"/>
          <circle cx="740" cy="180" r="18"/>
          <circle cx="820" cy="370" r="24"/>
          <circle cx="730" cy="480" r="18"/>
          <circle cx="680" cy="700" r="21"/>
          <circle cx="770" cy="810" r="21"/>
          <circle cx="270" cy="270" r="18"/>
          <circle cx="700" cy="240" r="24"/>
          <circle cx="700" cy="570" r="18"/>
          <circle cx="650" cy="790" r="18"/>
        </g>
        <g className="sp-dots" fill="#b4c2ff">
          <circle cx="290" cy="360" r="7"/>
          <circle cx="215" cy="455" r="6"/>
          <circle cx="240" cy="740" r="7"/>
          <circle cx="300" cy="770" r="6"/>
          <circle cx="470" cy="760" r="6"/>
          <circle cx="380" cy="260" r="6"/>
          <circle cx="520" cy="200" r="5"/>
          <circle cx="740" cy="180" r="6"/>
          <circle cx="820" cy="370" r="8"/>
          <circle cx="730" cy="480" r="6"/>
          <circle cx="680" cy="700" r="7"/>
          <circle cx="770" cy="810" r="7"/>
          <circle cx="270" cy="270" r="6"/>
          <circle cx="700" cy="240" r="8"/>
          <circle cx="700" cy="570" r="6"/>
          <circle cx="650" cy="790" r="6"/>
          <circle cx="610" cy="280" r="5"/>
          <circle cx="860" cy="270" r="5"/>
          <circle cx="150" cy="560" r="4"/>
          <circle cx="560" cy="230" r="5"/>
        </g>
        <rect x="100" y="100" width="824" height="824" fill="url(#spm-sheen)"/>
      </g>
      <g>
        <circle className="sp-link" cx="328" cy="426" r="7" fill="#5b6488"/>
        <circle className="sp-link" cx="328" cy="598" r="7" fill="#5b6488"/>
        <g className="sp-a"><circle cx="328" cy="340" r="64" fill="#f59e0b" opacity="0.5" filter="url(#spm-soft)"/>
        <circle cx="328" cy="340" r="47" fill="#0e1636" stroke="#f5a524" strokeWidth="18"/>
        <rect x="440" y="308" width="280" height="64" rx="32" fill="#f4f4f7"/></g>
        <g className="sp-b"><circle cx="328" cy="512" r="64" fill="#3b82f6" opacity="0.6" filter="url(#spm-soft)"/>
        <circle cx="328" cy="512" r="56" fill="#4f8cff"/>
        <circle cx="328" cy="512" r="16" fill="#0b1026"/>
        <rect x="440" y="480" width="340" height="64" rx="32" fill="#c9cad4"/></g>
        <g className="sp-g"><circle cx="328" cy="684" r="64" fill="#22c55e" opacity="0.45" filter="url(#spm-soft)"/>
        <circle cx="328" cy="684" r="56" fill="#4ade80"/>
        <path d="M302 686 L321 705 L356 668" fill="none" stroke="#0b1a12" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round"/>
        <rect x="440" y="652" width="200" height="64" rx="32" fill="#8e8f9c"/></g>
      </g>
    </svg>
  );
}
function Ico({ n, s = 18, c = "currentColor", force }: { n: string; s?: number; c?: string; force?: string }) {
  const RAW: Record<string, string> = {
    update: '<rect x="3.5" y="3.5" width="17" height="17" rx="5.5"/><path d="M12 16V8.3"/><path d="m8.6 11.6 3.4-3.4 3.4 3.4"/>',
    gear: '<path d="M4 7.5h8.8"/><path d="M17.2 7.5H20"/><circle className="om-k1" cx="15" cy="7.5" r="2.2"/><path d="M4 16.5h2.8"/><path d="M11.2 16.5H20"/><circle className="om-k2" cx="9" cy="16.5" r="2.2"/>',
    bell: '<path d="M6 10.2a6 6 0 0 1 12 0c0 3.1.7 4.7 1.6 5.8a.9.9 0 0 1-.7 1.5H5.1a.9.9 0 0 1-.7-1.5c.9-1.1 1.6-2.7 1.6-5.8Z"/><path d="M10 20.3a2.2 2.2 0 0 0 4 0"/><path d="M12 4.2V2.8"/>',
  };
  if (force && RAW[n]) {
    // Open state: the icon is an image with the color baked in, so no host rule on color, stroke or fill can hide it.
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="' + force + '" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + RAW[n] + "</svg>";
    return <img data-force="on" src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)} alt="" aria-hidden="true" width={s} height={s} style={{ display: "block", flex: "none", width: s, height: s, maxWidth: "none", opacity: 1, filter: "none", visibility: "visible", pointerEvents: "none" }} />;
  }
  const P: Record<string, ReactNode> = {
    search: <><circle cx="10.8" cy="10.8" r="6.3" /><path d="m15.4 15.4 4.6 4.6" /></>,
    bell: <><path d="M6 10.2a6 6 0 0 1 12 0c0 3.1.7 4.7 1.6 5.8a.9.9 0 0 1-.7 1.5H5.1a.9.9 0 0 1-.7-1.5c.9-1.1 1.6-2.7 1.6-5.8Z" /><path d="M10 20.3a2.2 2.2 0 0 0 4 0" /><path d="M12 4.2V2.8" /></>,
    folder: <><path d="M3.5 7A2.5 2.5 0 0 1 6 4.5h3.1a2 2 0 0 1 1.6.8l1 1.2H18A2.5 2.5 0 0 1 20.5 9v8a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 17Z" /><path d="M3.5 10.5h17" /></>,
    term: <path d="M4 6l6 6-6 6M13 18h7" />,
    plus: <><rect x="3.5" y="3.5" width="17" height="17" rx="5.5" /><path d="M12 8.2v7.6" /><path d="M8.2 12h7.6" /></>,
    grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="2.2" /><rect x="13.5" y="3.5" width="7" height="7" rx="2.2" /><rect x="13.5" y="13.5" width="7" height="7" rx="2.2" /><rect x="3.5" y="13.5" width="7" height="7" rx="2.2" /></>,
    list: <><path d="M9 6.5h11" /><path d="M9 12h11" /><path d="M9 17.5h11" /><path d="M4.5 6.5h.01" /><path d="M4.5 12h.01" /><path d="M4.5 17.5h.01" /></>,
    gear: <><path d="M4 7.5h8.8" /><path d="M17.2 7.5H20" /><circle cx="15" cy="7.5" r="2.2" /><path d="M4 16.5h2.8" /><path d="M11.2 16.5H20" /><circle cx="9" cy="16.5" r="2.2" /></>,
    arrow: <><path d="M7 7h10v10" /><path d="M7 17 17 7" /></>,
    check: <path d="M20 6 9 17l-5-5" />,
    more: <><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /><circle cx="5" cy="12" r="1" /></>,
    chev: <path d="m9 18 6-6-6-6" />,
    x: <><path d="M18 6 6 18" /><path d="m6 6 12 12" /></>,
    update: <><rect x="3.5" y="3.5" width="17" height="17" rx="5.5" /><path d="M12 16V8.3" /><path d="m8.6 11.6 3.4-3.4 3.4 3.4" /></>,
    info: <><circle cx="12" cy="12" r="10" /><path d="m16 12-4-4-4 4" /><path d="M12 16V8" /></>,
    sparkle: <><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" /><path d="M20 3v4" /><path d="M22 5h-4" /></>,
    pulse: <path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2" />,
    bug: <><path d="m8 2 1.88 1.88" /><path d="M14.12 3.88 16 2" /><path d="M9 7.13v-1a3.003 3.003 0 1 1 6 0v1" /><path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6" /><path d="M12 20v-9" /><path d="M6.53 9C4.6 8.8 3 7.1 3 5" /><path d="M6 13H2" /><path d="M3 21c0-2.1 1.7-3.9 3.8-4" /><path d="M20.97 5c0 2.1-1.6 3.8-3.5 4" /><path d="M22 13h-4" /><path d="M17.2 17c2.1.1 3.8 1.9 3.8 4" /></>,
    grip: <><circle cx="9" cy="6.5" r="1.3" /><circle cx="15" cy="6.5" r="1.3" /><circle cx="9" cy="12" r="1.3" /><circle cx="15" cy="12" r="1.3" /><circle cx="9" cy="17.5" r="1.3" /><circle cx="15" cy="17.5" r="1.3" /></>,
    user: <><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>,
    bolt: <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" />,
    alert: <><circle cx="12" cy="12" r="10" /><path d="M12 8v4" /><path d="M12 16h.01" /></>,
    home: <><path d="M4 10.6 10.7 4.9a2 2 0 0 1 2.6 0L20 10.6" /><path d="M5.8 9.4V18a2 2 0 0 0 2 2h8.4a2 2 0 0 0 2-2V9.4" /><path d="M9.8 20v-4.6a2.2 2.2 0 0 1 4.4 0V20" /></>,
    flag: <><path d="M5.5 20.5v-16" /><path d="M5.5 5.2c2.2-1.2 4.3-1.2 6.5 0s4.3 1.2 6.5 0v9c-2.2 1.2-4.3 1.2-6.5 0s-4.3-1.2-6.5 0" /></>,
    filecode: <><path d="M13.5 3.5H7.5A2.5 2.5 0 0 0 5 6v12a2.5 2.5 0 0 0 2.5 2.5h9A2.5 2.5 0 0 0 19 18V9Z" /><path d="M13.5 3.5V7.5A1.5 1.5 0 0 0 15 9h4" /><path d="m10.3 12.3-2 2 2 2" /><path d="m13.7 12.3 2 2-2 2" /></>,
    chat: <><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h8A2.5 2.5 0 0 1 17 6.5v4A2.5 2.5 0 0 1 14.5 13H9l-3.8 3.2a.5.5 0 0 1-.8-.4V13A2.5 2.5 0 0 1 4 10.7Z" /><path d="M17 8.5h.5A2.5 2.5 0 0 1 20 11v4.2A2.5 2.5 0 0 1 17.5 17.7h-.3v2.1a.5.5 0 0 1-.8.4L13.5 18" /></>,
    book: <><path d="M12 6.8C10.4 5.6 8.5 5 6.3 5H4.5A1.5 1.5 0 0 0 3 6.5v10.8a1.5 1.5 0 0 0 1.5 1.5h1.8c2.2 0 4.1.6 5.7 1.8 1.6-1.2 3.5-1.8 5.7-1.8h1.8a1.5 1.5 0 0 0 1.5-1.5V6.5A1.5 1.5 0 0 0 19.5 5h-1.8c-2.2 0-4.1.6-5.7 1.8Z" /><path d="M12 6.8v13.8" /></>,
    bot: <><path d="M12 8V4H8" /><rect width="16" height="12" x="4" y="8" rx="2" /><path d="M2 14h2" /><path d="M20 14h2" /><path d="M15 13v2" /><path d="M9 13v2" /></>,
    hand: <><path d="M18 11V6a2 2 0 0 0-4 0" /><path d="M14 10V4a2 2 0 0 0-4 0v2" /><path d="M10 10.5V6a2 2 0 0 0-4 0v8" /><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" /></>,
    play: <><circle cx="12" cy="12" r="10" /><path d="m10 8 6 4-6 4z" /></>,
    flask: <><path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2" /><path d="M8.5 2h7" /><path d="M7 16h10" /></>,
    rocket: <><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" /><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" /><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" /><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" /></>,
    code: <><path d="m16 18 6-6-6-6" /><path d="m8 6-6 6 6 6" /></>,
    target: <><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="2" /></>,
    testtube: <><path d="M14.5 2v17.5c0 1.4-1.1 2.5-2.5 2.5s-2.5-1.1-2.5-2.5V2" /><path d="M8.5 2h7" /><path d="M14.5 16h-5" /></>,
    wifioff: <><path d="M12 20h.01" /><path d="M8.5 16.429a5 5 0 0 1 7 0" /><path d="M5 12.859a10 10 0 0 1 5.17-2.69" /><path d="M19 12.859a10 10 0 0 0-2.007-1.523" /><path d="M2 8.82a15 15 0 0 1 4.177-2.643" /><path d="M22 8.82a15 15 0 0 0-11.288-3.764" /><path d="m2 2 20 20" /></>,
    key: <><path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4" /><path d="m21 2-9.6 9.6" /><circle cx="7.5" cy="15.5" r="5.5" /></>,
    chevdown: <path d="m6 9 6 6 6-6" />,
    wrench: <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />,
    refresh: <><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" /><path d="M8 16H3v5" /></>,
  };
  return <svg ref={(el: SVGSVGElement | null) => { if (!el) return; const all = [el as SVGElement, ...Array.from(el.querySelectorAll<SVGElement>("*"))]; all.forEach((x) => { if (force) { x.setAttribute("stroke", force); x.style.setProperty("stroke", force, "important"); x.style.setProperty("color", force, "important"); } else { x.style.removeProperty("stroke"); x.style.removeProperty("color"); if (x !== el) x.removeAttribute("stroke"); } }); }} data-force={force ? "on" : undefined} width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={force ?? c} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}>{P[n]}</svg>;
}
const bs = (bg: string, fg: string, x?: CSSProperties): CSSProperties => ({ height: 36, padding: "0 14px", borderRadius: 10, border: "1px solid transparent", background: bg, color: fg, fontWeight: 600, fontSize: 13, display: "inline-flex", alignItems: "center", gap: 7, whiteSpace: "nowrap", flex: "none", ...x });
const panel: CSSProperties = { background: C.panel, border: "1px solid " + C.line, borderRadius: 16 };
const lab: CSSProperties = { fontSize: 12, fontWeight: 500, color: C.muted };
const ttl: CSSProperties = { fontWeight: 650, color: C.text };
const stripOf = (c: string) => "inset 3px 0 0 " + c;
const TYPE_IC: Record<string, string> = { feature: "sparkle", bug: "bug", hotfix: "bolt" };
function TypeChip({ type, label = true }: { type: string; label?: boolean }) {
  return <span title={"Tipo: " + type} style={{ display: "inline-flex", alignItems: "center", gap: 5, height: 20, padding: label ? "0 7px 0 5px" : "0 4px", borderRadius: 6, border: "1px solid " + C.line2, color: C.muted, fontSize: 11.5, fontWeight: 600, flex: "none", whiteSpace: "nowrap" }}><Ico n={TYPE_IC[type] || "sparkle"} s={12} />{label ? type : null}</span>;
}
const TB_CSS = ".om{container:om/inline-size}.om .tb-h{display:flex;flex-wrap:nowrap;align-items:center;gap:10px;height:64px;padding:0 20px;box-sizing:border-box;border-bottom:1px solid #2e3860;overflow:visible;position:relative;z-index:5}.om .tb-l{display:flex;align-items:center;gap:10px;flex:0 1 auto;min-width:0;}.om .tb-c{flex:1 1 200px;min-width:38px;max-width:420px;margin:0 auto}.om .tb-r{display:flex;align-items:center;gap:8px;flex:none}.om .tb-tabs{display:flex;align-items:center;gap:4px;min-width:0;overflow:hidden}.om .tb-tab{flex:none}.om .tb-search-t{flex:1 1 auto;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;text-align:left}.om .tb-i{display:inline-flex;align-items:center;justify-content:center;flex:none}@container om (max-width:1040px){.om .tb-doc-t,.om .tb-kbd{display:none}.om .tb-c{flex:0 1 260px}.om .tb-doc{padding:0!important;width:36px;justify-content:center}.om .tb-tab-t{max-width:90px!important}}@container om (max-width:940px){.om .tb-search-t{display:none}.om .tb-c{flex:0 0 38px;margin:0 0 0 auto}.om .tb-search{padding:0!important;justify-content:center}.om .tb-sw-t{display:none!important}}@container om (max-width:860px){.om .tb-tab-t{display:none!important}.om .tb-logo-t{display:none!important}.om .tb-tab{padding:0 8px!important}.om .tb-sw{padding:0 4px!important}}@container om (max-width:720px){.om .tb-search-t{display:none}.om .tb-c{flex:0 0 38px;margin:0 0 0 auto}.om .tb-search{padding:0!important;justify-content:center}.om .tb-h{padding:0 12px;gap:6px}.om .tb-tabs .tb-tab:not(.tb-tab-on){display:none}}@container om (max-width:520px){.om .tb-tabs,.om .tb-div{display:none}}";
type TbTab = { id: string; title: string; dot: string; on?: boolean };
type TopOpen = "" | "bell" | "gear" | "upd" | "doc" | "acct";
type DocState = "ok" | "warn" | "bad";
const DOC_PATH = "M2.8 12.5h3.4a1 1 0 0 0 .95-.7l1.7-5.3a.6.6 0 0 1 1.15 0l3.1 11a.6.6 0 0 0 1.15 0l1.7-5.3a1 1 0 0 1 .95-.7h4.3";
const DOC_RAW = '<path d="' + DOC_PATH + '"/>';
function DocIcon({ s = 20, open = false }: { s?: number; open?: boolean }) {
  if (open) {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#4338ca" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + DOC_RAW + "</svg>";
    return <img data-force="on" src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)} alt="" aria-hidden="true" width={s} height={s} style={{ display: "block", flex: "none", width: s, height: s, maxWidth: "none", opacity: 1, filter: "none", visibility: "visible", pointerEvents: "none" }} />;
  }
  return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><path d={DOC_PATH} /></svg>;
}
const DOC_INFO: Record<DocState, { tip: string; color: string; ink: string; count: number; title: string }> = {
  ok: { tip: "Doctor: tudo em dia", color: "#4ade80", ink: "#86efac", count: 0, title: "Tudo em dia" },
  warn: { tip: "Doctor: 2 avisos", color: "#f5a524", ink: "#f5c46a", count: 2, title: "2 avisos" },
  bad: { tip: "Doctor: 1 erro", color: "#f87171", ink: "#fca5a5", count: 1, title: "1 erro" },
};
const DOC_CHECKS: Record<DocState, { t: string; d: string; s: "ok" | "warn" | "bad" }[]> = {
  ok: [
    { t: "Git", d: "Clean repository on the correct branch", s: "ok" },
    { t: "Orch Studio version", d: "orch 2.12.0, all up to date", s: "ok" },
    { t: "Agent context", d: "CLAUDE.md and skills found", s: "ok" },
    { t: "Claude Code", d: "Conectado", s: "ok" },
  ],
  warn: [
    { t: "Git", d: "Clean repository on the correct branch", s: "ok" },
    { t: "Orch Studio version", d: "orch 2.11.4 installed, 2.12.0 available", s: "warn" },
    { t: "Agent context", d: "Review skill missing description", s: "warn" },
    { t: "Claude Code", d: "Conectado", s: "ok" },
  ],
  bad: [
    { t: "Git", d: "Folder is not a git repository yet", s: "bad" },
    { t: "Orch Studio version", d: "orch 2.12.0, all up to date", s: "ok" },
    { t: "Agent context", d: "Waiting for git init", s: "warn" },
    { t: "Claude Code", d: "Conectado", s: "ok" },
  ],
};
const DOC_CSS = ".om .doc-wrap{position:relative;display:inline-flex;flex:none}.om .doc-btn{position:relative;width:36px;height:36px;border-radius:10px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:0;background:transparent;color:#c5cbe0;cursor:pointer;flex:none}.om .doc-dot{position:absolute;top:4px;right:4px;min-width:8px;height:8px;border-radius:5px;box-sizing:border-box;box-shadow:0 0 0 2px #0b1020;pointer-events:none}.om .doc-dot[data-n]{top:1px;right:0;min-width:15px;height:15px;padding:0 3px;border-radius:8px;display:grid;place-items:center;font-size:9.5px;font-weight:700;line-height:1;color:#0b1020}.om .doc-btn[data-state=open] .doc-dot{box-shadow:0 0 0 2px #f7f8fc}.om .doc-pop{position:absolute;top:calc(100% + 8px);right:0;z-index:46;width:340px;max-width:calc(100vw - 40px);box-sizing:border-box;padding:14px;border-radius:16px;background:#161c36;border:1px solid #2e3860;box-shadow:0 18px 48px -16px #000000b3,inset 0 1px 0 #ffffff0d;display:flex;flex-direction:column;gap:10px;text-align:left;cursor:default;color:#e3e7f3}.om .doc-item{display:flex;gap:10px;align-items:flex-start;padding:8px 10px;border-radius:10px;background:#0b10204d;border:1px solid #2e386080}.om .doc-st{width:18px;height:18px;border-radius:9px;display:grid;place-items:center;flex:none;margin-top:1px}.om .doc-run{height:36px;border-radius:10px;border:0;padding:0 14px;font-size:13px;font-weight:600;color:#fff;background:linear-gradient(135deg,#7c4dff,#6a5cff);cursor:pointer;display:inline-flex;align-items:center;gap:7px;white-space:nowrap;flex:none}";
function DocStatus({ s }: { s: "ok" | "warn" | "bad" }) {
  const c = s === "ok" ? "#4ade80" : s === "warn" ? "#f5a524" : "#f87171";
  return (
    <span className="doc-st" aria-hidden="true" style={{ background: c + "26", color: s === "ok" ? "#86efac" : s === "warn" ? "#f5c46a" : "#fca5a5" }}>
      <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">{s === "ok" ? <path d="m5.5 12.5 4.3 4.3L18.5 7.5" /> : s === "warn" ? <><path d="M12 6.5v6.5" /><path d="M12 17.2h.01" /></> : <><path d="m7.5 7.5 9 9" /><path d="m16.5 7.5-9 9" /></>}</svg>
    </span>
  );
}
function DoctorButton({ state, open, onToggle, say, checked = "00:41" }: { state: DocState; open: boolean; onToggle: (v: boolean) => void; say: (m: string) => void; checked?: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const info = DOC_INFO[state];
  const close = (focus: boolean) => { onToggle(false); if (focus) btn.current?.focus(); };
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (ev: Event) => { const e = ev as unknown as { target: unknown }; if (wrap.current && !wrap.current.contains(e.target as Node)) onToggle(false); };
    const onKey = (ev: Event) => { const e = ev as unknown as { key: string; stopPropagation: () => void }; if (e.key === "Escape") { e.stopPropagation(); close(true); } };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey, true); };
  }, [open]);
  return (
    <div className="doc-wrap" ref={wrap} onClick={(e) => e.stopPropagation()}>
      <button ref={btn} type="button" data-kbd="G D" className={"om-ib doc-btn" + (open ? " om-on" : "")} data-state={open ? "open" : "closed"} data-tip={open ? undefined : info.tip} aria-label={"Doctor: " + info.tip.replace("Doctor: ", "")} aria-haspopup="dialog" aria-expanded={open} onClick={(e) => { e.stopPropagation(); onToggle(!open); }}>
        <DocIcon s={20} open={open} />
        {info.count > 0
          ? <span className="doc-dot" data-n={info.count} aria-hidden="true" style={{ background: info.color }}>{info.count}</span>
          : <span className="doc-dot" aria-hidden="true" style={{ background: info.color, boxShadow: "0 0 0 2px " + (open ? "#f7f8fc" : "#0b1020") + ", 0 0 6px 1px " + info.color + "80" }} />}
      </button>
      {open && (
        <div className="doc-pop" role="dialog" aria-label="Project health (Doctor)">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 4, background: info.color, flex: "none" }} />
            <span style={{ flex: 1, fontSize: 14, fontWeight: 650, color: "#f7f8fc" }}>Doctor · {info.title}</span>
            <span role="button" tabIndex={0} className="lg-x" aria-label="Close Doctor" onClick={() => close(true)} onKeyDown={(e: KeyboardEvent<HTMLElement>) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); close(true); } }}><svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg></span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {DOC_CHECKS[state].map((c) => (
              <div key={c.t} className="doc-item">
                <DocStatus s={c.s} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "#f7f8fc" }}>{c.t}</div>
                  <div style={{ fontSize: 12, color: "#c5cbe0", lineHeight: 1.4 }}>{c.d}</div>
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "stretch", gap: 10, paddingTop: 2 }}>
            <span style={{ flex: 1, fontSize: 12, color: "#b4bcd6", whiteSpace: "nowrap" }}>Last checked: today, {checked} (UTC-3)</span>
            <button type="button" className="doc-run" style={{ justifyContent: "center" }} onClick={() => { say("Run orch doctor"); close(false); }}><DocIcon s={15} />Run Doctor</button>
          </div>
        </div>
      )}
    </div>
  );
}
function TopBar({ mono, say, open, onOpen, project, badge, tabs = [], homeOn = true, doctor = "ok", onSearch, extra, notifs, demo }: { mono: string; say: (m: string) => void; open: TopOpen; onOpen: (k: TopOpen) => void; project?: string; badge?: string; tabs?: TbTab[]; homeOn?: boolean; doctor?: "ok" | "bad" | "setup"; waiting?: number; onSearch?: () => void; extra?: ReactNode; notifs?: Notif[]; demo?: boolean }) {
  const isP = !!project;
  const press = (fn: () => void) => ({ tabIndex: 0, onClick: (e: { stopPropagation: () => void }) => { e.stopPropagation(); fn(); }, onKeyDown: (e: KeyboardEvent<HTMLElement>) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); fn(); } } });
  const flat = { display: "inline-flex", alignItems: "center", boxSizing: "border-box" as const, cursor: "pointer", userSelect: "none" as const, outline: "none" };
  return (
    <header className="tb-h" role="banner" aria-label="Barra superior">
      <div className="tb-l">
        <span aria-label="Orch Studio" style={{ display: "inline-flex", alignItems: "center", gap: 10, flex: "none", marginLeft: -13, lineHeight: 0 }}>
          <OrchMark size={36} /><span className="tb-logo-t" style={{ display: "inline-flex", height: 20, width: 80, flex: "none" }}><img src={LOGO} alt="" style={{ display: "block", height: 20, width: "auto", maxWidth: "none", maxHeight: 20 }} /></span>
        </span>
        {isP && <>
          <span className="tb-div" aria-hidden="true" style={{ width: 1, height: 20, background: C.line2, margin: "0 4px", flex: "none" }} />
          <div role="button" {...press(() => say("Abre o menu do projeto: trocar, abrir no editor, esquecer"))} className="tb-sw" aria-label={"Projeto " + project} style={{ ...flat, gap: 8, height: 36, padding: "0 10px 0 6px", borderRadius: 10, color: C.text, fontWeight: 600, fontSize: 13.5, flex: "none" }}>
            <span style={{ width: 24, height: 24, borderRadius: 7, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 10.5, fontWeight: 700, color: "#fff", background: C.violet2, flex: "none" }}>{badge || project.slice(0, 2).toUpperCase()}</span>
            <span className="tb-sw-t">{project}</span><Ico n="chevdown" s={14} />
          </div>
          <div className="tb-tabs" role="tablist" aria-label="Abas">
            <div className={"tb-tab" + (homeOn ? " tb-tab-on" : "")} role="tab" aria-selected={homeOn} {...press(() => say("Go to Home"))} style={{ ...flat, gap: 7, height: 34, padding: "0 10px", borderRadius: 9, fontSize: 13, whiteSpace: "nowrap", color: homeOn ? C.text : C.muted, fontWeight: homeOn ? 600 : 400, background: homeOn ? C.raised : "transparent" }}><Ico n="home" s={14} /><span className="tb-tab-t">Home</span></div>
            {tabs.map((t) => <div key={t.id} className={"tb-tab" + (t.on ? " tb-tab-on" : "")} role="tab" aria-selected={!!t.on} {...press(() => say("Abre o card " + t.id))} style={{ ...flat, gap: 7, height: 34, padding: "0 10px", borderRadius: 9, fontSize: 13, whiteSpace: "nowrap", color: t.on ? C.text : C.muted, fontWeight: t.on ? 600 : 400, background: t.on ? C.raised : "transparent", overflow: "hidden" }}>
              <span style={{ width: 7, height: 7, borderRadius: 4, background: t.dot, flex: "none" }} /><span style={{ fontFamily: mono, fontSize: 12, flex: "none" }}>{t.id}</span><span className="tb-tab-t om-ell" style={{ maxWidth: 130 }}>{t.title}</span><Ico n="x" s={12} /></div>)}
          </div>
        </>}
      </div>
      <div className="tb-c">
        <button type="button" className="tb-search" onClick={(e) => { e.stopPropagation(); if (onSearch) onSearch(); else say("Abre a paleta ⌘K"); }} aria-label="Buscar (⌘K)" style={{ width: "100%", height: 38, borderRadius: 12, border: "1px solid " + C.line2, background: C.rail, color: C.faint, display: "flex", alignItems: "center", gap: 10, padding: "0 12px", fontSize: 13, boxSizing: "border-box", cursor: "pointer" }}>
          <Ico n="search" s={16} /><span className="tb-search-t">{isP ? "Search card, file or action" : "Search project, card or action"}</span><span className="tb-kbd" style={{ marginLeft: "auto", fontFamily: mono, fontSize: 11, padding: "1px 6px", borderRadius: 5, border: "1px solid #3a4468", flex: "none" }}>⌘K</span>
        </button>
      </div>
      <div className="tb-r">
        {extra}<TopActions open={open} onOpen={onOpen} say={say} mono={mono} notifs={notifs} focusDemo={demo} doctor={doctor === "bad" ? "bad" : doctor === "setup" ? "warn" : "ok"} />
      </div>
    </header>
  );
}
function StepBar({ phase, color }: { phase: number; color: string }) {
  return <div aria-hidden="true" style={{ display: "grid", gridTemplateColumns: "repeat(10, 1fr)", gap: 3 }}>{PHASES.map((p, i) => <span key={p} style={{ height: 4, borderRadius: 2, background: i < phase ? "#8a93b8" : i === phase ? color : "#2e3860" }} />)}</div>;
}
type LegendItem = { c: string; ink: string; t: string; d: string };
const LG_RAW = '<path d="M10.9 3.6a2.5 2.5 0 0 1 2.2 0l6.4 3.1a1.2 1.2 0 0 1 0 2.2l-6.4 3.1a2.5 2.5 0 0 1-2.2 0L4.5 8.9a1.2 1.2 0 0 1 0-2.2Z"/><path d="m4.2 12.4 6.7 3.3a2.5 2.5 0 0 0 2.2 0l6.7-3.3"/><path d="m4.2 16.4 6.7 3.3a2.5 2.5 0 0 0 2.2 0l6.7-3.3"/>';
const LG_CSS = ".om .lg-wrap{position:relative;flex:none;display:inline-flex}.om .lg-btn{box-sizing:border-box;width:36px;height:36px;border-radius:10px;border:1px solid #2e3860;background:transparent;color:#c5cbe0;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0;outline:none;transition:background .15s,border-color .15s,color .15s}.om .lg-btn:hover{background:#ffffff0d;border-color:#3a4570;color:#f7f8fc}.om .lg-btn[data-state=open],.om .lg-btn[data-state=open]:hover{background:#ffffff;border-color:#ffffff}.om .lg-btn:focus-visible{outline:2px solid #c5cbe0;outline-offset:2px}.om .lg-pop{position:absolute;top:calc(100% + 8px);right:0;z-index:45;width:324px;max-width:calc(100vw - 48px);box-sizing:border-box;padding:14px;border-radius:16px;background:#161c36;-webkit-backdrop-filter:blur(16px) saturate(140%);backdrop-filter:blur(16px) saturate(140%);border:1px solid #2e3860;box-shadow:0 18px 48px -16px #000000b3,inset 0 1px 0 #ffffff0d;display:flex;flex-direction:column;gap:10px;animation:lg-in .15s ease-out;transform-origin:100% 0;text-align:left;cursor:default}@keyframes lg-in{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}}.om .lg-pop[data-align=left]{right:auto;left:0;transform-origin:0 0}.om .lg-head{display:flex;align-items:flex-start;gap:10px}.om .lg-x{box-sizing:border-box;width:28px;height:28px;border-radius:8px;border:0;background:transparent;color:#c5cbe0;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0;margin:-4px -4px 0 0;flex:none}.om .lg-x:hover{background:#ffffff14;color:#f7f8fc}.om .lg-x:focus-visible{outline:2px solid #c5cbe0;outline-offset:1px}.om .lg-list{display:flex;flex-direction:column;gap:6px}.om .lg-mini{box-sizing:border-box;display:flex;align-items:center;gap:12px;min-height:52px;padding:8px 12px 8px 14px;border-radius:12px;background:#151c36;border:1px solid #2e3860}.om .lg-foot{font-size:11.5px;color:#b4bcd6;display:flex;align-items:center;gap:6px}.om .lg-chip{box-sizing:border-box;height:36px;padding:0 6px 0 10px;border-radius:18px;display:inline-flex;align-items:center;gap:7px;font-size:13px;font-weight:550;white-space:nowrap;cursor:pointer;flex:none;user-select:none;outline:none;transition:background .15s,border-color .15s}.om .lg-chip:focus-visible{outline:2px solid #c5cbe0;outline-offset:2px}.om .lg-bar{width:3px;height:14px;border-radius:2px;flex:none}.om .lg-n{box-sizing:border-box;min-width:22px;height:20px;padding:0 6px;border-radius:10px;display:inline-flex;align-items:center;justify-content:center;font-size:11.5px;font-weight:650;background:#1c2444;border:1px solid #3a4570;color:#e3e7f3}@media (prefers-reduced-motion:reduce){.om .lg-pop{animation:none}.om .lg-btn{transition:none}}";
function LegendIcon({ size = 18, open }: { size?: number; open: boolean }) {
  if (open) {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#4338ca" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + LG_RAW + "</svg>";
    return <img data-force="on" src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)} alt="" aria-hidden="true" width={size} height={size} style={{ display: "block", flex: "none", width: size, height: size, maxWidth: "none", opacity: 1, filter: "none", visibility: "visible", pointerEvents: "none" }} />;
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><path d="M10.9 3.6a2.5 2.5 0 0 1 2.2 0l6.4 3.1a1.2 1.2 0 0 1 0 2.2l-6.4 3.1a2.5 2.5 0 0 1-2.2 0L4.5 8.9a1.2 1.2 0 0 1 0-2.2Z"  /><path d="m4.2 12.4 6.7 3.3a2.5 2.5 0 0 0 2.2 0l6.7-3.3"  /><path d="m4.2 16.4 6.7 3.3a2.5 2.5 0 0 0 2.2 0l6.7-3.3" />  </svg>;
}
function LegendButton({ items, title, foot }: { items: LegendItem[]; title: string; foot: string }) {
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLDivElement>(null);
  const close = (focus: boolean) => { setOpen(false); if (focus) btn.current?.focus(); };
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (ev: Event) => { const e = ev as unknown as { target: unknown }; if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (ev: Event) => { const e = ev as unknown as { key: string; stopPropagation: () => void }; if (e.key === "Escape") { e.stopPropagation(); close(true); } };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey, true); };
  }, [open]);
  const toggle = () => {
    if (!open && wrap.current) { const r = wrap.current.getBoundingClientRect(); const host = wrap.current.closest(".om"); const hl = host ? host.getBoundingClientRect().left : 0; setLeft(r.right - 324 < hl + 8); }
    setOpen(!open);
  };
  const press = (fn: () => void) => ({ onClick: (e: { stopPropagation: () => void }) => { e.stopPropagation(); fn(); }, onKeyDown: (e: KeyboardEvent<HTMLElement>) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); fn(); } } });
  return (
    <div className="lg-wrap" ref={wrap} onClick={(e) => e.stopPropagation()}>
      <div ref={btn} role="button" tabIndex={0} className="lg-btn" data-state={open ? "open" : "closed"} aria-label="Side rail color legend" title="Legenda" aria-haspopup="dialog" aria-expanded={open} {...press(toggle)}><LegendIcon open={open} /></div>
      {open && (
        <div className="lg-pop" role="dialog" aria-label={title} data-align={left ? "left" : "right"}>
          <div className="lg-head">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 650, color: "#f7f8fc" }}>{title}</div>
              <div style={{ fontSize: 12, color: "#b4bcd6", marginTop: 2 }}>The range of 3 px on the left edge says what situation the item is in.</div>
            </div>
            <div role="button" tabIndex={0} className="lg-x" aria-label="Close legend" {...press(() => close(true))}><svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg></div>
          </div>
          <div className="lg-list">
            {items.map((it) => (
              <div key={it.t} className="lg-mini" style={{ boxShadow: "inset 3px 0 0 " + it.c }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13, fontWeight: 650, color: it.ink }}><span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 4, background: it.c, flex: "none" }} />{it.t}</div>
                  <div style={{ fontSize: 12, color: "#c5cbe0", lineHeight: 1.4, marginTop: 2 }}>{it.d}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="lg-foot">{foot}</div>
        </div>
      )}
    </div>
  );
}
function StateChip({ label, count, color, ink, on, onClick, role }: { label: string; count: number; color?: string; ink?: string; on: boolean; onClick: () => void; role?: "tab" }) {
  return (
    <div role={role || "button"} tabIndex={0} className="lg-chip" aria-selected={role ? on : undefined} aria-pressed={role ? undefined : on} onClick={onClick}
      onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } }}
      style={{ border: "1px solid " + (on ? "#8b7bff" : "#2e3860"), background: on ? "#8b7bff22" : "transparent", color: on ? "#f7f8fc" : "#c5cbe0" }}>
      {color && <span aria-hidden="true" className="lg-bar" style={{ background: color }} />}
      <span>{label}</span>
      <span className="om-n lg-n" style={ink ? { color: ink, borderColor: color + "55" } : undefined}>{count}</span>
    </div>
  );
}
type SegItem<K extends string> = { k: K; label?: string; icon?: ReactNode; bar?: string; ink?: string; count?: number; aria?: string; title?: string };
const SG_CSS = ".om .sg{box-sizing:border-box;display:inline-flex;align-items:center;height:36px;padding:3px;gap:2px;border-radius:10px;border:1px solid #2e3860;background:#151c36;flex:none;max-width:100%}.om .sg-scroll{overflow-x:auto;overflow-y:hidden;scrollbar-width:none;flex:0 1 auto;min-width:0}.om .sg-scroll::-webkit-scrollbar{display:none}.om .sg-i{box-sizing:border-box;height:28px;padding:0 10px;border-radius:7px;border:0;background:transparent;color:#c5cbe0;display:inline-flex;align-items:center;justify-content:center;gap:7px;font:inherit;font-size:13px;font-weight:550;line-height:1;white-space:nowrap;cursor:pointer;flex:none;user-select:none;outline:none;transition:background .15s,color .15s}.om .sg-i:hover{color:#f7f8fc;background:#ffffff0a}.om .sg-i[data-on=\"1\"],.om .sg-i[data-on=\"1\"]:hover{background:#1c2444;color:#f7f8fc;box-shadow:inset 0 0 0 1px #3a4570}.om .sg-i:focus-visible{outline:2px solid #c5cbe0;outline-offset:-2px}.om .sg-ico{width:32px;padding:0}.om .sg-bar{width:3px;height:14px;border-radius:2px;flex:none}.om .sg-n{box-sizing:border-box;min-width:20px;height:18px;padding:0 6px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:650;background:#1c2444;border:1px solid #3a4570;color:#e3e7f3}.om .sg-i[data-on=\"1\"] .sg-n{background:#151c36}.om .sg-loose{box-sizing:border-box;height:36px;padding:0 12px;border-radius:10px;border:1px solid #2e3860;background:#151c36;color:#c5cbe0;display:inline-flex;align-items:center;justify-content:center;gap:7px;font:inherit;font-size:12.5px;font-weight:550;white-space:nowrap;cursor:pointer;flex:none;outline:none}.om .sg-loose:hover{color:#f7f8fc;border-color:#3a4570}.om .sg-loose[aria-pressed=\"true\"]{background:#1c2444;color:#f7f8fc;border-color:#3a4570}.om .sg-loose:disabled{opacity:.5;cursor:default}.om .sg-loose:focus-visible{outline:2px solid #c5cbe0;outline-offset:2px}.om .lg-btn{background:#151c36}@media (prefers-reduced-motion:reduce){.om .sg-i{transition:none}}.om .sg-acts .lg-btn{width:32px;height:28px;border:0;border-radius:7px;background:transparent}.om .sg-acts .lg-btn[data-state=open]{background:#ffffff}.om .sg-acts button.sg-i{appearance:none;font:inherit;font-size:13px}.om .sg-acts .sg-i[aria-pressed='true']{background:#1c2444;color:#f7f8fc;box-shadow:inset 0 0 0 1px #3a4570}";
function SegGroup<K extends string>({ items, value, onChange, label, tabs, scroll }: { items: SegItem<K>[]; value: K; onChange: (k: K) => void; label: string; tabs?: boolean; scroll?: boolean }) {
  return (
    <div className={scroll ? "sg sg-scroll" : "sg"} role={tabs ? "tablist" : "group"} aria-label={label}>
      {items.map((o) => {
        const on = o.k === value;
        const pick = () => onChange(o.k);
        return (
          <div key={o.k} role={tabs ? "tab" : "button"} tabIndex={0} className={"sg-i" + (o.label ? "" : " sg-ico")} data-on={on ? "1" : "0"}
            aria-selected={tabs ? on : undefined} aria-pressed={tabs ? undefined : on} aria-label={o.aria} title={o.title}
            onClick={pick} onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } }}>
            {o.bar && <span aria-hidden="true" className="sg-bar" style={{ background: o.bar }} />}
            {o.icon}
            {o.label && <span>{o.label}</span>}
            {o.count !== undefined && <span className="om-n sg-n" style={o.ink ? { color: o.ink } : undefined}>{o.count}</span>}
          </div>
        );
      })}
    </div>
  );
}
type FFOption = { k: string; label: string; icon?: ReactNode };
type FFSection = { id: string; title: string; value: string; options: FFOption[]; onChange: (k: string) => void };
type FFToken = { id: string; label: string; onRemove: () => void };
const FF_CSS = ".om .ff{position:relative;box-sizing:border-box;display:flex;align-items:center;gap:6px;height:36px;padding:0 3px 0 11px;border-radius:10px;border:1px solid #2e3860;background:#151c36;flex:1 1 280px;min-width:220px;max-width:520px}.om .ff:focus-within{border-color:#4a5688}.om .ff-ic{display:inline-flex;color:#b4bcd6;flex:none}.om .ff input.ff-in{flex:1 1 60px;min-width:48px;height:28px!important;min-height:0!important;border:0!important;background:transparent!important;padding:0!important;margin:0;font:inherit;font-size:13px!important;line-height:28px!important;color:#f7f8fc!important;outline:none!important;box-shadow:none!important;border-radius:0!important}.om .ff-tok{box-sizing:border-box;display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 3px 0 8px;border-radius:7px;background:#1c2444;border:1px solid #3a4570;color:#e3e7f3;font-size:12px;font-weight:550;white-space:nowrap;flex:none;max-width:180px}.om .ff-tok span{overflow:hidden;text-overflow:ellipsis}.om .ff-x{width:18px;height:18px;border-radius:5px;display:inline-flex;align-items:center;justify-content:center;color:#c5cbe0;cursor:pointer;flex:none}.om .ff-x:hover{background:#ffffff14;color:#f7f8fc}.om .ff-x:focus-visible{outline:2px solid #c5cbe0;outline-offset:0}.om .ff-k{box-sizing:border-box;min-width:20px;height:20px;padding:0 5px;border-radius:6px;border:1px solid #3a4570;color:#b4bcd6;font-size:11px;display:inline-flex;align-items:center;justify-content:center;flex:none}.om .ff-btn{box-sizing:border-box;height:28px;padding:0 9px;border-radius:7px;display:inline-flex;align-items:center;gap:6px;color:#c5cbe0;font-size:12.5px;font-weight:600;cursor:pointer;flex:none;white-space:nowrap;outline:none;user-select:none}.om .ff-btn:hover{background:#ffffff0d;color:#f7f8fc}.om .ff-btn[data-state=open],.om .ff-btn[data-on=\"1\"]{background:#1c2444;color:#f7f8fc;box-shadow:inset 0 0 0 1px #3a4570}.om .ff-btn:focus-visible{outline:2px solid #c5cbe0;outline-offset:-2px}.om .ff-cnt{box-sizing:border-box;min-width:18px;height:18px;padding:0 5px;border-radius:6px;background:#151c36;border:1px solid #3a4570;color:#f7f8fc;font-size:11px;font-weight:650;display:inline-flex;align-items:center;justify-content:center}.om .ff-pop{position:absolute;top:calc(100% + 8px);right:0;z-index:46;width:340px;max-width:calc(100vw - 48px);box-sizing:border-box;padding:12px;border-radius:12px;background:#161c36;border:1px solid #2e3860;box-shadow:0 18px 48px -16px #000000b3,inset 0 1px 0 #ffffff0d;display:flex;flex-direction:column;gap:12px;text-align:left;cursor:default}.om .ff-pop[data-align=left]{right:auto;left:0}.om .ff-head{display:flex;align-items:center;justify-content:space-between;gap:8px}.om .ff-clear{color:#c5cbe0;font-size:12.5px;font-weight:600;cursor:pointer;padding:2px 4px;border-radius:6px;outline:none}.om .ff-clear:hover{color:#f7f8fc}.om .ff-clear[aria-disabled=\"true\"]{opacity:.45;cursor:default}.om .ff-clear:focus-visible{outline:2px solid #c5cbe0;outline-offset:1px}.om .ff-sec{display:flex;flex-direction:column;gap:6px}.om .ff-lbl{font-size:11.5px;font-weight:650;letter-spacing:.04em;text-transform:uppercase;color:#b4bcd6}.om .ff-pop .sg{display:flex;flex-wrap:wrap;height:auto;min-height:36px}.om .ff-opt{box-sizing:border-box;height:28px;padding:0 10px;border-radius:7px;display:inline-flex;align-items:center;gap:7px;color:#c5cbe0;font-size:13px;font-weight:550;cursor:pointer;white-space:nowrap;outline:none;user-select:none}.om .ff-opt:hover{color:#f7f8fc;background:#ffffff0a}.om .ff-opt[aria-checked=\"true\"]{background:#1c2444;color:#f7f8fc;box-shadow:inset 0 0 0 1px #3a4570}.om .ff-opt:focus-visible{outline:2px solid #c5cbe0;outline-offset:-2px}@media (max-width:520px){.om .ff-btn-t{display:none}}";
function FilterField({ value, onValue, placeholder, label, sections, tokens, onClear, inputRef, people }: { value: string; onValue: (v: string) => void; placeholder: string; label: string; sections: FFSection[]; tokens: FFToken[]; onClear: () => void; inputRef?: { current: HTMLInputElement | null }; people?: { id: string; title: string; people: Person[]; selected: string[]; onChange: (ids: string[]) => void } }) {
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLInputElement | null>(null);
  const close = (focus: boolean) => { setOpen(false); if (focus) btn.current?.focus(); };
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (ev: Event) => { const e = ev as unknown as { target: unknown }; if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (ev: Event) => { const e = ev as unknown as { key: string; stopPropagation: () => void }; if (e.key === "Escape") { const t = (ev as unknown as { target: { classList?: { contains: (c: string) => boolean }; value?: string } | null }).target; if (t && t.classList && t.classList.contains("pc-in") && t.value) return; e.stopPropagation(); close(true); } };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey, true); };
  }, [open]);
  const toggle = () => {
    if (!open && wrap.current) { const r = wrap.current.getBoundingClientRect(); const host = wrap.current.closest(".om"); const hl = host ? host.getBoundingClientRect().left : 0; setLeft(r.right - 340 < hl + 8); }
    setOpen(!open);
  };
  const press = (fn: () => void) => ({ onClick: (e: { stopPropagation: () => void }) => { e.stopPropagation(); fn(); }, onKeyDown: (e: KeyboardEvent<HTMLElement>) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); fn(); } } });
  const active = tokens.length;
  return (
    <div className="ff" ref={wrap}>
      <span className="ff-ic" aria-hidden="true"><svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"><circle cx="10.8" cy="10.8" r="6.3"  /><path d="m15.4 15.4 4.6 4.6" /></svg></span>
      {tokens.map((t) => (
        <span key={t.id} className="ff-tok" title={t.label}><span>{t.label}</span><span role="button" tabIndex={0} className="ff-x" aria-label={"Remove filter " + t.label} onClick={(e) => { e.stopPropagation(); t.onRemove(); }} onKeyDown={(e: KeyboardEvent<HTMLElement>) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); t.onRemove(); } }}><svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg></span></span>
      ))}
      <input ref={(el) => { inner.current = el; if (inputRef) inputRef.current = el; }} className="ff-in" value={value} onChange={(e: ChangeEvent<HTMLInputElement>) => onValue(e.target.value)} placeholder={tokens.length ? "Buscar…" : placeholder} aria-label={label} />
      <span className="ff-k" aria-hidden="true">/</span>
      <div ref={btn} role="button" tabIndex={0} className="ff-btn" data-state={open ? "open" : "closed"} data-on={active ? "1" : "0"} aria-haspopup="dialog" aria-expanded={open} aria-label={active ? "Filtros, " + active + (active === 1 ? " ativo" : " ativos") : "Filtros"} {...press(toggle)}>
        <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6.5h16"  /><path d="M4 12h16"  /><path d="M4 17.5h16"  /><circle cx="9" cy="6.5" r="2" fill="#151c36"  /><circle cx="15" cy="12" r="2" fill="#151c36"  /><circle cx="10.5" cy="17.5" r="2" fill="#151c36" /></svg>
        <span className="ff-btn-t">Filtros</span>
        {active > 0 && <span className="ff-cnt">{active}</span>}
      </div>
      {open && (
        <div className="ff-pop" role="dialog" aria-label="Filtros" data-align={left ? "left" : "right"}>
          <div className="ff-head">
            <span style={{ fontSize: 14, fontWeight: 650, color: "#f7f8fc" }}>Filtros</span>
            <span role="button" tabIndex={0} className="ff-clear" aria-disabled={active === 0} {...press(() => { if (active) onClear(); })}>Limpar</span>
          </div>
          {sections.map((s) => (
            <div key={s.id} className="ff-sec">
              <span className="ff-lbl" id={"ff-l-" + s.id}>{s.title}</span>
              <div className="sg" role="radiogroup" aria-labelledby={"ff-l-" + s.id}>
                {s.options.map((o) => {
                  const on = o.k === s.value;
                  return (
                    <div key={o.k} role="radio" tabIndex={0} className="ff-opt" aria-checked={on} onClick={() => s.onChange(o.k)} onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); s.onChange(o.k); } }}>
                      {o.icon}{o.label}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          {people && <PeopleCombo id={people.id} title={people.title} people={people.people} selected={people.selected} onChange={people.onChange} />}
        </div>
      )}
    </div>
  );
}
type Person = { id: string; name: string; me?: boolean; ex?: boolean };
const PC_CSS = ".om .pc{display:flex;flex-direction:column;gap:6px}.om .pc-box{position:relative}.om .pc-in{box-sizing:border-box;width:100%;height:34px!important;min-height:0!important;padding:0 64px 0 32px!important;border-radius:9px!important;border:1px solid #2e3860!important;background:#0f1530!important;color:#f7f8fc!important;font:inherit;font-size:13px!important;line-height:32px!important;outline:none!important}.om .pc-in:focus{border-color:#4a5688!important}.om .pc-in::placeholder{color:#b4bcd6;opacity:1}.om .pc-sic{position:absolute;left:10px;top:50%;transform:translateY(-50%);display:inline-flex;color:#b4bcd6;pointer-events:none}.om .pc-cnt{position:absolute;right:8px;top:50%;transform:translateY(-50%);box-sizing:border-box;height:20px;padding:0 7px;border-radius:6px;background:#1c2444;border:1px solid #3a4570;color:#e3e7f3;font-size:11px;font-weight:650;display:inline-flex;align-items:center}.om .pc-list{box-sizing:border-box;max-height:212px;overflow-y:auto;display:flex;flex-direction:column;gap:2px;padding:4px;border-radius:10px;border:1px solid #2e3860;background:#111733;scrollbar-width:thin;scrollbar-color:#3a4570 transparent}.om .pc-row{box-sizing:border-box;display:flex;align-items:center;gap:9px;min-height:34px;padding:3px 8px;border-radius:7px;color:#e3e7f3;font-size:13px;cursor:pointer;user-select:none;flex:none}.om .pc-row[data-act=\"1\"]{background:#ffffff0d}.om .pc-row[aria-selected=\"true\"]{color:#f7f8fc}.om .pc-av{box-sizing:border-box;width:24px;height:24px;border-radius:12px;display:inline-flex;align-items:center;justify-content:center;background:#1c2444;border:1px solid #3a4570;color:#e3e7f3;font-size:10px;font-weight:700;flex:none}.om .pc-row[aria-selected=\"true\"] .pc-av{background:#2b2470;border-color:#4a3fb0;color:#f7f8fc}.om .pc-nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.om .pc-tag{font-size:10.5px;font-weight:600;color:#b4bcd6;border:1px solid #3a4570;border-radius:6px;padding:0 5px;height:17px;display:inline-flex;align-items:center;flex:none}.om .pc-ck{box-sizing:border-box;width:17px;height:17px;border-radius:5px;border:1px solid #3a4570;display:inline-flex;align-items:center;justify-content:center;color:#0b1020;flex:none}.om .pc-row[aria-selected=\"true\"] .pc-ck{background:#c4b5fd;border-color:#c4b5fd}.om .pc-sep{height:1px;background:#2e3860;margin:3px 4px;flex:none}.om .pc-empty{padding:10px 8px;color:#b4bcd6;font-size:12.5px;text-align:center}";
function initialsOf(name: string) { const p = name.trim().split(/\s+/); return ((p[0]?.[0] || "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase(); }
function PeopleCombo({ id, title, people, selected, onChange }: { id: string; title: string; people: Person[]; selected: string[]; onChange: (ids: string[]) => void }) {
  const [qs, setQs] = useState("");
  const [act, setAct] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const me = people.filter((p) => p.me);
  const rest = people.filter((p) => !p.me);
  const match = (p: Person) => !qs || norm(p.name).includes(norm(qs));
  const sel = rest.filter((p) => selected.includes(p.id) && match(p));
  const unsel = rest.filter((p) => !selected.includes(p.id) && match(p));
  const rows = [...me.filter(match), ...sel, ...unsel];
  const toggle = (pid: string) => onChange(selected.includes(pid) ? selected.filter((x) => x !== pid) : [...selected, pid]);
  useEffect(() => { const el = listRef.current?.querySelector('[data-act="1"]') as HTMLElement | null; const box = listRef.current; if (el && box) { const r = el.getBoundingClientRect(); const b = box.getBoundingClientRect(); if (r.top < b.top) box.scrollTop -= b.top - r.top; else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom; } }, [act, qs]);
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setAct((a) => Math.min(rows.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAct((a) => Math.max(0, a - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); const p = rows[Math.min(act, rows.length - 1)]; if (p) toggle(p.id); }
    else if (e.key === "Escape" && qs) { e.preventDefault(); e.stopPropagation(); setQs(""); setAct(0); }
  };
  let sepDone = false;
  return (
    <div className="ff-sec pc">
      <span className="ff-lbl" id={"ff-l-" + id}>{title}</span>
      <div className="pc-box">
        <span className="pc-sic" aria-hidden="true"><svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"><circle cx="10.8" cy="10.8" r="6.3" /><path d="m15.4 15.4 4.6 4.6" /></svg></span>
        <input className="pc-in" role="combobox" aria-expanded={true} aria-controls={"pc-l-" + id} aria-autocomplete="list" aria-label={"Buscar em " + title} placeholder="Buscar pessoa" value={qs} onChange={(e: ChangeEvent<HTMLInputElement>) => { setQs(e.target.value); setAct(0); }} onKeyDown={onKey} />
        <span className="pc-cnt" aria-live="polite">{selected.length} {selected.length === 1 ? "selecionado" : "selecionados"}</span>
      </div>
      <div className="pc-list" role="listbox" aria-multiselectable="true" aria-labelledby={"ff-l-" + id} id={"pc-l-" + id} ref={listRef}>
        {rows.length === 0 && <div className="pc-empty">Nenhuma pessoa encontrada.</div>}
        {rows.map((p, i) => {
          const on = selected.includes(p.id);
          const sep = !p.me && !sepDone && i > 0 && rows[i - 1].me;
          if (sep) sepDone = true;
          return (
            <div key={p.id}>
              {sep && <div className="pc-sep" role="presentation" />}
              <div role="option" aria-selected={on} className="pc-row" data-act={i === Math.min(act, rows.length - 1) ? "1" : "0"} onMouseEnter={() => setAct(i)} onClick={() => toggle(p.id)}>
                <span className="pc-av" aria-hidden="true">{p.id}</span>
                <span className="pc-nm">{p.name}</span>
                {p.me && <span className="pc-tag">Eu</span>}
                {p.ex && <span className="pc-tag">exemplo</span>}
                <span className="pc-ck" aria-hidden="true">{on && <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
const personShort = (id: string, list: Person[]) => { const p = list.find((x) => x.id === id); return p ? (p.me ? "Eu" : p.name.split(" ")[0]) : id; };
const peopleToken = (prefix: string, ids: string[], list: Person[]) => prefix + ": " + personShort(ids[0], list) + (ids.length > 1 ? " +" + (ids.length - 1) : "");

// “Orch Studio”. Same code on every page. “I don’t care. ”
const EX: Record<string, ReactNode> = {
  branch: <><circle cx="6.5" cy="6" r="2.2" /><circle cx="6.5" cy="18" r="2.2" /><circle cx="17.5" cy="8" r="2.2" /><path d="M6.5 8.2v7.6" /><path d="M17.5 10.2c0 3.6-3 5.3-8.6 6.4" /></>,
  bulb: <><path d="M9 17.5h6" /><path d="M10 20.5h4" /><path d="M8.6 14.6A5.8 5.8 0 1 1 15.4 14.6c-.6.5-.9 1.2-.9 1.9v1H9.5v-1c0-.7-.3-1.4-.9-1.9Z" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17" /><path d="M8 3v4" /><path d="M16 3v4" /></>,
  camera: <><rect x="3" y="6.5" width="18" height="13.5" rx="3" /><path d="M8.5 6.5 10 4h4l1.5 2.5" /><circle cx="12" cy="13" r="3.5" /></>,
  card: <><rect x="3.5" y="4" width="17" height="16" rx="3" /><path d="M7.5 9h9" /><path d="M7.5 13h9" /><path d="M7.5 17h5" /></>,
  checks: <><path d="m3.8 7.2 1.8 1.8 3.2-3.4" /><path d="m3.8 16.2 1.8 1.8 3.2-3.4" /><path d="M12.5 7.5h7.5" /><path d="M12.5 16.5h7.5" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 1.8" /></>,
  coin: <><circle cx="12" cy="12" r="8.5" /><path d="M14.8 9.2c-.5-.8-1.5-1.3-2.8-1.3-1.7 0-2.8.8-2.8 2s1.1 1.7 2.8 2.1 2.8.9 2.8 2.1-1.1 2-2.8 2c-1.3 0-2.3-.5-2.8-1.3" /><path d="M12 6.2v1.7" /><path d="M12 16.1v1.7" /></>,
  commit: <><circle cx="12" cy="12" r="3.2" /><path d="M3 12h5.8" /><path d="M15.2 12H21" /></>,
  copy: <><rect x="8.5" y="8.5" width="12" height="12" rx="2.5" /><path d="M15.5 5.5V5a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h.5" /></>,
  edit: <><path d="M14.5 5.5 18.5 9.5" /><path d="M4 20l1-4.2L15.6 5.2a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.2 19Z" /></>,
  ext: <><path d="M13.5 4.5h6v6" /><path d="M19.5 4.5 11 13" /><path d="M17.5 14v3.5a2.5 2.5 0 0 1-2.5 2.5H7a2.5 2.5 0 0 1-2.5-2.5V9.5A2.5 2.5 0 0 1 7 7h3.5" /></>,
  eye: <><path d="M2.8 12C4.8 7.9 8.1 5.8 12 5.8s7.2 2.1 9.2 6.2c-2 4.1-5.3 6.2-9.2 6.2S4.8 16.1 2.8 12Z" /><circle cx="12" cy="12" r="2.8" /></>,
  file: <><path d="M13.5 3.5H7.5A2.5 2.5 0 0 0 5 6v12a2.5 2.5 0 0 0 2.5 2.5h9A2.5 2.5 0 0 0 19 18V9Z" /><path d="M13.5 3.5V7.5A1.5 1.5 0 0 0 15 9h4" /></>,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17" /><path d="M12 3.5c2.3 2.4 3.4 5.2 3.4 8.5s-1.1 6.1-3.4 8.5c-2.3-2.4-3.4-5.2-3.4-8.5S9.7 5.9 12 3.5Z" /></>,
  heart: <path d="M12 19.5s-7.5-4.4-7.5-9.6A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7.5 2.3c0 5.2-7.5 9.6-7.5 9.6Z" />,
  help: <><circle cx="12" cy="12" r="8.5" /><path d="M9.6 9.6a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.6" /><path d="M12 17h.01" /></>,
  history: <><path d="M4.2 12a7.8 7.8 0 1 0 2.3-5.5" /><path d="M4.2 4.5v4h4" /><path d="M12 8v4l2.8 1.7" /></>,
  layers: <><path d="M10.9 3.6a2.5 2.5 0 0 1 2.2 0l6.4 3.1a1.2 1.2 0 0 1 0 2.2l-6.4 3.1a2.5 2.5 0 0 1-2.2 0L4.5 8.9a1.2 1.2 0 0 1 0-2.2Z" /><path d="m4.2 12.4 6.7 3.3a2.5 2.5 0 0 0 2.2 0l6.7-3.3" /><path d="m4.2 16.4 6.7 3.3a2.5 2.5 0 0 0 2.2 0l6.7-3.3" /></>,
  lock: <><rect x="4.5" y="10.5" width="15" height="10" rx="3" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></>,
  minus: <path d="M6 12h12" />,
  palette: <><path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.3-1.1-1.6-1.1-2.7 0-.9.7-1.6 1.6-1.6h2.1a4.1 4.1 0 0 0 4.1-4.1C20.5 6.6 16.7 3.5 12 3.5Z" /><circle cx="8" cy="11" r=".9" /><circle cx="10.5" cy="7.5" r=".9" /><circle cx="14.8" cy="7.8" r=".9" /></>,
  push: <><path d="M12 15V4.5" /><path d="m8 8.5 4-4 4 4" /><path d="M5 19.5h14" /></>,
  route: <><circle cx="6.5" cy="18" r="2.2" /><circle cx="17.5" cy="6" r="2.2" /><path d="M8.7 18h7.8a3 3 0 0 0 0-6h-9a3 3 0 0 1 0-6h7.8" /></>,
  scale: <><path d="M12 4v16" /><path d="M8 20h8" /><path d="M5 7.5h14" /><path d="m5 7.5-2.5 6a3 3 0 0 0 5 0Z" /><path d="m19 7.5-2.5 6a3 3 0 0 0 5 0Z" /></>,
  scroll: <><rect x="5" y="3.5" width="14" height="17" rx="3" /><path d="M9 8.5h6" /><path d="M9 12h6" /><path d="M9 15.5h3.5" /></>,
  send: <><path d="M4.5 12 3.6 5a.8.8 0 0 1 1.1-.8L20 11.3a.8.8 0 0 1 0 1.4L4.7 19.8a.8.8 0 0 1-1.1-.8Z" /><path d="M4.5 12H11" /></>,
  shield: <><path d="M12 3.5 5 6.2v5.3c0 4.2 2.9 7.4 7 9 4.1-1.6 7-4.8 7-9V6.2Z" /><path d="m9.2 12 2 2 3.8-3.8" /></>,
  split: <><rect x="3.5" y="4" width="17" height="16" rx="3" /><path d="M12 4v16" /></>,
  stop: <rect x="6" y="6" width="12" height="12" rx="3" />,
  trash: <><path d="M4.5 6.5h15" /><path d="M9.5 6.5V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v1.5" /><path d="M6.5 6.5l.8 11.6a2.5 2.5 0 0 0 2.5 2.4h4.4a2.5 2.5 0 0 0 2.5-2.4l.8-11.6" /></>,
  tree: <><path d="M4.5 4.5v11a2 2 0 0 0 2 2h3" /><path d="M4.5 9.5h5" /><rect x="11.5" y="7" width="8" height="5" rx="2" /><rect x="11.5" y="15" width="8" height="5" rx="2" /></>,
  undo: <><path d="M9 14.5 4.5 10 9 5.5" /><path d="M4.5 10H15a4.5 4.5 0 0 1 0 9h-3" /></>,
  logout: <><path d="M14.5 4.5h3a2.5 2.5 0 0 1 2.5 2.5v10a2.5 2.5 0 0 1-2.5 2.5h-3" /><path d="M10 16.5 5.5 12 10 7.5" /><path d="M5.5 12H15" /></>,
  sun: <><circle cx="12" cy="12" r="3.8" /><path d="M12 3v1.8M12 19.2V21M3 12h1.8M19.2 12H21M5.6 5.6l1.3 1.3M17.1 17.1l1.3 1.3M5.6 18.4l1.3-1.3M17.1 6.9l1.3-1.3" /></>,
  moon: <path d="M19.5 14.2A7.8 7.8 0 0 1 9.8 4.5a7.8 7.8 0 1 0 9.7 9.7Z" />,
  monitor: <><rect x="3" y="4.5" width="18" height="12" rx="2.5" /><path d="M9 20h6" /><path d="M12 16.5V20" /></>,
  checkall: <><path d="m3.5 12.5 4 4 8-9" /><path d="m12 16 .5.5 8-9" /></>,
  inbox: <><path d="M3.5 13.5 6 6.2A2.5 2.5 0 0 1 8.4 4.5h7.2A2.5 2.5 0 0 1 18 6.2l2.5 7.3" /><path d="M3.5 13.5V17a2.5 2.5 0 0 0 2.5 2.5h12a2.5 2.5 0 0 0 2.5-2.5v-3.5h-5l-1.2 2h-4.6l-1.2-2Z" /></>,
};
function I({ n, s = 18, c = "currentColor" }: { n: string; s?: number; c?: string }) {
  if (!(n in EX)) return <Ico n={n} s={s} c={c} />;
  return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}>{EX[n]}</svg>;
}

// Tokens of meaning: amber needs you, red error, blue only status, green completed, neutral total.
type Tone = "you" | "agent" | "ok" | "bad" | "neutral" | "violet";
const TONE: Record<Tone, { dot: string; ink: string; bg: string; bd: string }> = {
  you: { dot: "#f5a524", ink: "#f5c46a", bg: "#f5a52414", bd: "#f5a52455" },
  agent: { dot: "#60a5fa", ink: "#93c5fd", bg: "#60a5fa14", bd: "#60a5fa50" },
  ok: { dot: "#4ade80", ink: "#86efac", bg: "#4ade8012", bd: "#4ade8048" },
  bad: { dot: "#f87171", ink: "#fca5a5", bg: "#f8717114", bd: "#f8717150" },
  neutral: { dot: "#8a93b8", ink: "#c5cbe0", bg: "transparent", bd: "#3a4570" },
  violet: { dot: "#8b7bff", ink: "#e3e7f3", bg: "#1c2444", bd: "#8b7bff50" },
};

const DS_CSS = ".om .om-ib{width:36px!important;height:36px!important;border-radius:10px!important}.om .om-av{width:32px!important;height:32px!important;border-radius:16px!important;margin:0 2px}"
  + ".om .btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:7px;height:36px;padding:0 14px;border-radius:10px;border:1px solid transparent;font-size:13px;font-weight:600;line-height:1;white-space:nowrap;flex:none;cursor:pointer;transition:background .15s,border-color .15s,filter .15s;outline:none}"
  + ".om .btn[data-size='32']{height:32px;padding:0 11px;font-size:12.5px;gap:6px}.om .btn[data-icon-only]{width:36px;padding:0}.om .btn[data-size='32'][data-icon-only]{width:32px}"
  + ".om .btn[data-v=primary]{background:linear-gradient(135deg,#8b7bff,#5b6cff);color:#fff;box-shadow:0 6px 20px -8px #7c6cffb3}.om .btn[data-v=you]{background:#f5a524;color:#1a1206}"
  + ".om .btn[data-v=neutral],.om .btn[data-v=destructive]{background:transparent;color:#f7f8fc;border-color:#3a4570}.om .btn[data-v=destructive] svg{color:#fca5a5}.om .btn[data-v=ghost]{background:transparent;color:#c5cbe0}"
  + ".om .btn[data-v=primary]:hover,.om .btn[data-v=you]:hover{filter:brightness(1.1)}.om .btn[data-v=neutral]:hover,.om .btn[data-v=destructive]:hover,.om .btn[data-v=ghost]:hover{background:#ffffff0d;color:#f7f8fc}"
  + ".om .btn:focus-visible,.om .btn.is-focus,.om .om-ib.is-focus,.om .om-av.is-focus{outline:2px solid #c5cbe0!important;outline-offset:2px}.om .btn.is-hover[data-v=neutral],.om .btn.is-hover[data-v=ghost],.om .btn.is-hover[data-v=destructive],.om .om-ib.is-hover{background:#ffffff12!important;color:#f7f8fc!important}.om .btn.is-hover[data-v=primary],.om .btn.is-hover[data-v=you]{filter:brightness(1.1)}.om .btn:disabled{opacity:.45;cursor:not-allowed;filter:none}"
  + ".om .chip{box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 8px 0 6px;border-radius:7px;border:1px solid #2e3860;background:#1c2444;font-size:12px;font-weight:600;white-space:nowrap;flex:none;line-height:1}.om .chip-bar{width:3px;height:12px;border-radius:2px;flex:none}"
  + ".om .kbd{display:inline-grid;place-items:center;min-width:20px;height:20px;padding:0 5px;box-sizing:border-box;border-radius:6px;border:1px solid #3a4570;color:#c5cbe0;font-size:11px;font-weight:500;line-height:1;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}"
  + ".om .cnt{display:inline-grid;place-items:center;min-width:20px;height:18px;padding:0 5px;box-sizing:border-box;border-radius:6px;border:1px solid #3a4570;font-size:11px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1}"
  + ".om .pbar{height:6px;border-radius:3px;background:#2e3860;overflow:hidden}.om .pbar>span{display:block;height:100%;border-radius:3px}"
  + ".om .pop{position:absolute;z-index:46;box-sizing:border-box;padding:14px;border-radius:16px;background:#161c36;border:1px solid #2e3860;box-shadow:0 18px 48px -16px #000000b3,inset 0 1px 0 #ffffff0d;display:flex;flex-direction:column;gap:10px;text-align:left;cursor:default;color:#e3e7f3}"
  + ".om .menu-i{box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;height:36px;padding:0 10px;border:0;border-radius:8px;background:transparent;color:#e3e7f3;font-size:13px;font-weight:500;text-align:left;cursor:pointer}.om .menu-i:hover,.om .menu-i:focus-visible{background:#ffffff0d;color:#f7f8fc;outline:none}.om .menu-i>.kbd{margin-left:auto}.om .menu-sep{height:1px;background:#2e3860;margin:4px 0}"
  + ".om .toast{position:absolute;right:16px;bottom:46px;z-index:60;display:inline-flex;align-items:center;gap:8px;max-width:calc(100% - 32px);box-sizing:border-box;min-height:36px;padding:8px 12px;border-radius:10px;background:#1c2444;border:1px solid #3a4570;font-size:12.5px;color:#f7f8fc;box-shadow:0 10px 30px -8px #000c}"
  + ".om .ta{display:flex;align-items:center;gap:4px;flex:none}.om .ta-sep{width:1px;height:20px;background:#2e3860;margin:0 6px;flex:none}"
  + ".om .om-ib.is-focus[data-tip]::after{content:attr(data-tip) '   ' attr(data-kbd);position:absolute;top:calc(100% + 8px);left:50%;transform:translateX(-50%);white-space:pre;padding:4px 8px;border-radius:7px;background:#1c2444;border:1px solid #2e3860;color:#f7f8fc;font-size:12px;font-weight:500;z-index:50;pointer-events:none}"
  + ".om .ta-n{position:absolute;top:2px;right:1px;min-width:16px;height:16px;padding:0 4px;box-sizing:border-box;border-radius:8px;font-size:10px;font-weight:700;line-height:16px;text-align:center;color:#0b1020;box-shadow:0 0 0 2px #070a16;pointer-events:none;font-variant-numeric:tabular-nums}"
  + ".om .ta-dot{position:absolute;top:6px;right:6px;width:8px;height:8px;border-radius:4px;box-shadow:0 0 0 2px #070a16;pointer-events:none}.om .om-on .ta-n,.om .om-on .ta-dot{box-shadow:0 0 0 2px #f7f8fc}"
  + ".om [data-tip][data-kbd]:hover::after,.om [data-tip][data-kbd]:focus-visible::after{content:attr(data-tip) '   ' attr(data-kbd)!important;white-space:pre!important}"
  + ".om .ta-wrap{position:relative;display:inline-flex;flex:none}.om .ta-pop{top:calc(100% + 8px);right:0;width:360px;max-width:calc(100vw - 40px)}"
  + ".om .nt-i{display:grid;grid-template-columns:24px minmax(0,1fr) auto;gap:10px;align-items:start;padding:9px 10px;border-radius:10px;cursor:pointer}.om .nt-i:hover{background:#ffffff08}.om .nt-ic{width:24px;height:24px;border-radius:7px;display:grid;place-items:center}"
  + ".om .nt-u{width:7px;height:7px;border-radius:4px;background:#c4b5fd;margin-top:7px}";

type BtnV = "primary" | "you" | "neutral" | "ghost" | "destructive";
function Button({ v = "neutral", size = 36, icon, iconRight, children, onClick, disabled, title, full, label, demo }: { demo?: "hover" | "focus"; v?: BtnV; size?: 36 | 32; icon?: string; iconRight?: string; children?: ReactNode; onClick?: () => void; disabled?: boolean; title?: string; full?: boolean; label?: string }) {
  const s = size === 32 ? 14 : 16;
  return <button type="button" className={"btn" + (demo ? " is-" + demo : "")} data-v={v} data-size={String(size)} data-icon-only={children ? undefined : ""} title={title} aria-label={label || (children ? undefined : title)} disabled={disabled}
    onClick={(e) => { e.stopPropagation(); if (!disabled && onClick) onClick(); }} style={full ? { width: "100%" } : undefined}>{icon && <I n={icon} s={s} />}{children}{iconRight && <I n={iconRight} s={s} />}</button>;
}
function IconButton({ icon, label, onClick, open, kbd, size = 36, demo }: { demo?: "hover" | "focus"; icon: string; label: string; onClick?: () => void; open?: boolean; kbd?: string; size?: 36 | 32 }) {
  return <button type="button" className={"om-ib" + (open ? " om-on" : "") + (demo ? " is-" + demo : "")} data-state={open ? "open" : "closed"} data-tip={open ? undefined : label} data-kbd={kbd} aria-label={label} aria-expanded={open === undefined ? undefined : open}
    onClick={(e) => { e.stopPropagation(); if (onClick) onClick(); }} style={size === 32 ? { width: 32, height: 32 } : undefined}><I n={icon} s={size === 32 ? 16 : 20} c={open ? "#4338ca" : "currentColor"} /></button>;
}
function StatusChip({ t, children, noBar }: { t: Tone; children: ReactNode; noBar?: boolean }) {
  return <span className="chip" style={{ color: TONE[t].ink }}>{!noBar && <span className="chip-bar" aria-hidden="true" style={{ background: TONE[t].dot }} />}{children}</span>;
}
function Kbd({ children }: { children: ReactNode }) { return <span className="kbd">{children}</span>; }
function Count({ n, t = "neutral" }: { n: number | string; t?: Tone }) { return <span className="cnt" style={{ color: TONE[t].ink, borderColor: t === "neutral" ? "#3a4570" : TONE[t].bd }}>{n}</span>; }
function ProgressBar({ pct, t = "ok", label }: { pct: number; t?: Tone; label: string }) {
  return <div className="pbar" role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: Math.max(0, Math.min(100, pct)) + "%", background: t === "neutral" ? "#8a93b8" : TONE[t].dot }} /></div>;
}
function Toast({ text }: { text: string }) { return text ? <div role="status" className="toast"><I n="check" s={14} c="#86efac" />{text}</div> : null; }
function EmptyState({ icon, title, text, children }: { icon: string; title: string; text: string; children?: ReactNode }) {
  return <div style={{ background: "#151c36", border: "1px dashed #3a4570", borderRadius: 16, padding: "40px 24px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 10 }}>
    <span style={{ width: 48, height: 48, borderRadius: 14, display: "grid", placeItems: "center", background: "#1c2444", border: "1px solid #3a4570", color: "#c5cbe0" }}><I n={icon} s={22} /></span>
    <div style={{ fontWeight: 650, color: "#f7f8fc", fontSize: 16 }}>{title}</div><div style={{ color: "#c5cbe0", maxWidth: 460, fontSize: 13.5 }}>{text}</div>
    {children && <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap", justifyContent: "center" }}>{children}</div>}
  </div>;
}
function Skeleton({ h = 16, w = "100%", r = 10 }: { h?: number; w?: number | string; r?: number }) { return <div className="om-skel" style={{ height: h, width: w, borderRadius: r }} />; }

// Notifications: What the actual app warns today (pending decisions and stopped cards) + "Delivery", proposal.
type NKind = "you" | "bad" | "ok";
interface Notif { id: string; proj: string; card?: string; title: string; text: string; kind: NKind; when: string; day: "Today" | "Yesterday"; unread: boolean; type: string; proposal?: boolean }
const NOTIFS: Notif[] = [
  { id: "n1", proj: "orch-demo", card: "33", title: "Pagamento por Pix", text: "Validate 2 of 5 criteria in staging", kind: "you", when: "1 hour ago 12 min 1 h", day: "Today", unread: true, type: "Validate in staging" },
  { id: "n2", proj: "orch-demo", card: "32", title: "Export report to CSV", text: "Stopped: hit Claude usage limit, resumes at 2:40 PM", kind: "bad", when: "1 hour ago 25 min", day: "Today", unread: true, type: "Card parado · limite do Claude" },
  { id: "n3", proj: "calculator", card: "07", title: "Calculation history", text: "Review and commit: 4 files waiting", kind: "you", when: "4 hours ago", day: "Today", unread: true, type: "Revisar e commitar" },
  { id: "n4", proj: "orch-demo", card: "35", title: "Login com Google", text: "Answer 2 refinement questions", kind: "you", when: "1 hour ago", day: "Today", unread: false, type: "Answer questions" },
  { id: "n5", proj: "orch-demo", card: "31", title: "Add two numbers", text: "Shipped to production", kind: "ok", when: "There's 2 h", day: "Today", unread: false, type: "Shipped (proposal)", proposal: true },
  { id: "n6", proj: "calculator", card: "05", title: "Division by zero", text: "Stopped: 3 consecutive test failures", kind: "bad", when: "ontem, 18:20", day: "Yesterday", unread: false, type: "Card parado · falhas seguidas" },
  { id: "n7", proj: "orch-demo", card: "29", title: "Tela de extrato", text: "Give review verdict", kind: "you", when: "ontem, 16:05", day: "Yesterday", unread: false, type: "Revision verdict" },
];
const N_IC: Record<NKind, string> = { you: "hand", bad: "alert", ok: "check" };
function NotifRow({ n, onOpen, onRead, mono }: { n: Notif; onOpen: () => void; onRead?: () => void; mono: string }) {
  return <div className="nt-i" role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => { if (e.key === "Enter") onOpen(); }} style={{ boxShadow: "inset 3px 0 0 " + TONE[n.kind].dot }}>
    <span className="nt-ic" style={{ background: TONE[n.kind].bg, color: TONE[n.kind].ink, border: "1px solid " + TONE[n.kind].bd }}><I n={N_IC[n.kind]} s={13} /></span>
    <span style={{ minWidth: 0 }}>
      <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600, color: "#f7f8fc", minWidth: 0 }}>{n.card && <span style={{ fontFamily: mono, fontSize: 12, color: "#c5cbe0", flex: "none" }}>{n.card}</span>}<span className="om-ell">{n.title}</span></span>
      <span style={{ display: "block", fontSize: 12.5, color: TONE[n.kind].ink, lineHeight: 1.4 }}>{n.text}</span>
      <span style={{ display: "block", fontSize: 11.5, color: "#b4bcd6" }}>{n.proj} · {n.when}</span>
    </span>
    <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>{n.unread ? <span className="nt-u" aria-label="Unread" /> : <span style={{ width: 7 }} />}
      {onRead && n.unread && <button type="button" className="om-ib" aria-label="Mark as read" data-tip="Mark as read" onClick={(e) => { e.stopPropagation(); onRead(); }} style={{ width: 28, height: 28 }}><I n="check" s={14} /></button>}</span>
  </div>;
}
const badgeTxt = (n: number) => (n > 9 ? "9+" : String(n));

// Upper bar · right group (proposal): Doctor, Notifications, Settings  36 px, icon 20 px, ghost.
type TaOpen = "" | "doc" | "bell" | "acct";
function TopActions({ open, onOpen, say, doctor = "ok", notifs = NOTIFS, mono, showDoctor = true, focusDemo }: { focusDemo?: boolean; open: string; onOpen: (k: TaOpen) => void; say: (m: string) => void; doctor?: DocState; notifs?: Notif[]; mono: string; showDoctor?: boolean }) {
  const [list, setList] = useState<Notif[]>(notifs);
  const [theme, setTheme] = useState<"escuro" | "claro" | "sistema">("escuro");
  const bellRef = useRef<HTMLDivElement>(null);
  const acctRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setList(notifs); }, [notifs]);
  useEffect(() => {
    if (open !== "bell" && open !== "acct") return undefined;
    const ref = open === "bell" ? bellRef : acctRef;
    const onDown = (ev: Event) => { const e = ev as unknown as { target: unknown }; if (ref.current && !ref.current.contains(e.target as Node)) onOpen(""); };
    const onKey = (ev: Event) => { const e = ev as unknown as { key: string; stopPropagation: () => void }; if (e.key === "Escape") { e.stopPropagation(); onOpen(""); } };
    document.addEventListener("mousedown", onDown); document.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey, true); };
  }, [open]);
  const unread = list.filter((n) => n.unread);
  const act = unread.filter((n) => n.kind !== "ok");
  const badTone = act.some((n) => n.kind === "bad") ? "#f87171" : "#f5a524";
  const bellTip = act.length ? act.length + (act.length === 1 ? " notification needs you" : " notifications need you") : unread.length ? unread.length + " unread" : "Notifications";
  const readAll = () => setList(list.map((n) => ({ ...n, unread: false })));
  return (
    <div className="ta" role="group" aria-label="Status e conta">
      {showDoctor && <DoctorButton state={doctor} open={open === "doc"} onToggle={(v) => onOpen(v ? "doc" : "")} say={say} />}
      <div className="ta-wrap" ref={bellRef} onClick={(e) => e.stopPropagation()}>
        <button type="button" className={"om-ib" + (open === "bell" ? " om-on" : "") + (focusDemo ? " is-focus" : "")} data-state={open === "bell" ? "open" : "closed"} data-tip={open === "bell" ? undefined : bellTip} data-kbd="G N" aria-label={"Notifications: " + bellTip} aria-haspopup="dialog" aria-expanded={open === "bell"} onClick={() => onOpen(open === "bell" ? "" : "bell")}>
          <Ico n="bell" s={20} force={open === "bell" ? "#4338ca" : undefined} />
          {act.length > 0 ? <span className="ta-n" style={{ background: badTone }}>{badgeTxt(act.length)}</span> : unread.length > 0 ? <span className="ta-dot" style={{ background: "#c5cbe0" }} /> : null}
        </button>
        {open === "bell" && <div className="pop ta-pop" role="dialog" aria-label="Notifications">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}><b style={{ flex: 1, fontSize: 14, color: "#f7f8fc" }}>Notifications</b>{unread.length > 0 && <Button v="ghost" size={32} icon="checkall" onClick={readAll}>Marcar todas como lidas</Button>}</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 2, maxHeight: 300, overflowY: "auto" }}>
            {unread.length === 0 ? <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, padding: "18px 8px", textAlign: "center" }}><span style={{ width: 36, height: 36, borderRadius: 10, display: "grid", placeItems: "center", background: "#1c2444", border: "1px solid #3a4570", color: "#86efac" }}><I n="check" s={18} /></span><b style={{ fontSize: 13.5, color: "#f7f8fc" }}>Tudo em dia</b><span style={{ fontSize: 12.5, color: "#c5cbe0" }}>No decision waiting for you.</span></div>
              : unread.slice(0, 4).map((n) => <NotifRow key={n.id} n={n} mono={mono} onOpen={() => { setList(list.map((x) => (x.id === n.id ? { ...x, unread: false } : x))); onOpen(""); say("Abre o card " + (n.card || "") + " em " + n.proj); }} />)}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, borderTop: "1px solid #2e3860", paddingTop: 10 }}><span style={{ flex: 1, fontSize: 12, color: "#b4bcd6" }}>{unread.length} unread de {list.length}</span><Button size={32} onClick={() => { onOpen(""); say("Vai para Notifications (tela completa)"); }}>Ver todas</Button></div>
        </div>}
      </div>
      <button type="button" className="om-ib om-gear" data-state="closed" data-tip="Settings" data-kbd="⌘ ," aria-label="Settings" onClick={(e) => { e.stopPropagation(); onOpen(""); say("Vai para Settings"); }}><Ico n="gear" s={20} /></button>
      <span className="ta-sep" aria-hidden="true" />
      <div className="ta-wrap" ref={acctRef} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="om-av" data-tip={open === "acct" ? undefined : "Conta"} data-kbd="G P" aria-label="Conta: Wellintton Lisboa" aria-haspopup="menu" aria-expanded={open === "acct"} onClick={() => onOpen(open === "acct" ? "" : "acct")}>WL</button>
        {open === "acct" && <div className="pop ta-pop" role="menu" aria-label="Conta" style={{ width: 272, padding: 8, gap: 2 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 8px 10px" }}><span className="om-av" aria-hidden="true" style={{ cursor: "default" }}>WL</span><span style={{ minWidth: 0 }}><b style={{ display: "block", fontSize: 13.5, color: "#f7f8fc" }}>Wellintton Lisboa</b><span className="om-ell" style={{ display: "block", fontSize: 12, color: "#b4bcd6" }}>e-mail do git · orch 2.12.0</span></span></div>
          <div className="menu-sep" />
          <button type="button" role="menuitem" className="menu-i" onClick={() => { onOpen(""); say("Vai para Settings › Perfil"); }}><I n="user" s={16} />Perfil<span className="kbd">G P</span></button>
          <button type="button" role="menuitem" className="menu-i" onClick={() => { onOpen(""); say("Vai para Settings"); }}><Ico n="gear" s={16} />Settings<span className="kbd">⌘ ,</span></button>
          <div style={{ display: "flex", alignItems: "center", gap: 10, height: 44, padding: "0 4px 0 10px" }}><I n={theme === "claro" ? "sun" : theme === "sistema" ? "monitor" : "moon"} s={16} c="#c5cbe0" /><span style={{ flex: 1, fontSize: 13, color: "#e3e7f3" }}>Tema</span>
            <SegGroup label="Tema" value={theme} onChange={(k) => { setTheme(k); say("Tema: " + k); }} items={[{ k: "escuro", icon: <I n="moon" s={14} />, aria: "Escuro" }, { k: "claro", icon: <I n="sun" s={14} />, aria: "Claro" }, { k: "sistema", icon: <I n="monitor" s={14} />, aria: "Sistema" }]} /></div>
          <div className="menu-sep" />
          <button type="button" role="menuitem" className="menu-i" onClick={() => { onOpen(""); say("Sign out in this browser"); }}><I n="logout" s={16} />Sign out</button>
        </div>}
      </div>
    </div>
  );
}

// FilterField pronto para listas simples: o mesmo campo "Search or filter…" com Filtros e tokens.
function QuickFilter({ label, title, options, initial = "", grow }: { label: string; title: string; options: FFOption[]; initial?: string; grow?: boolean }) {
  const [v, setV] = useState(initial);
  const [opt, setOpt] = useState(options[0].k);
  const cur = options.find((o) => o.k === opt);
  return <div style={{ display: "flex", flex: grow ? "1 1 auto" : "0 1 auto", minWidth: 0 }}><FilterField value={v} onValue={setV} placeholder="Search or filter…" label={label} onClear={() => { setV(""); setOpt(options[0].k); }}
    sections={[{ id: "f", title, value: opt, options, onChange: setOpt }]} tokens={opt === options[0].k || !cur ? [] : [{ id: "f", label: title + ": " + cur.label, onRemove: () => setOpt(options[0].k) }]} /></div>;
}

const STEPS: { k: string; t: string; d: string }[] = [
  { k: "token", t: "Reading session key", d: "TokenStore.take() reads #token= from the link and clears the address bar" },
  { k: "server", t: "Connecting to orch serve", d: "GET /api/session (returns version)" },
  { k: "projects", t: "Loading projects", d: "GET /api/projects" },
  { k: "profile", t: "Loading your profile", d: "GET /api/profile" },
  { k: "doctor", t: "Running doctor checks", d: "GET /api/projects/:pid/health when the route is for a project" },
];
type SplashMode = "ok" | "erro" | "token";
function Splash({ mode, reduced, run, onRetry, mono }: { mode: SplashMode; reduced: boolean; run: number; onRetry: () => void; mono: string }) {
  const [step, setStep] = useState(0);
  const [failed, setFailed] = useState(false);
  const [details, setDetails] = useState(false);
  const retryRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { setStep(0); setFailed(false); setDetails(false); }, [run, mode]);
  useEffect(() => {
    if (mode === "token" || failed || step >= STEPS.length) return undefined;
    const wait = reduced ? 220 : step === 0 ? 1150 : 95;
    const t = setTimeout(() => { if (mode === "erro" && step === 1) setFailed(true); else setStep(step + 1); }, mode === "erro" && step === 1 ? (reduced ? 400 : 700) : wait);
    return () => clearTimeout(t);
  }, [step, failed, mode, run, reduced]);
  useEffect(() => { if (failed) { const opt: FocusOptions & { focusVisible?: boolean } = { focusVisible: false }; retryRef.current?.focus(opt); } }, [failed]);
  const done = step >= STEPS.length;
  const pct = Math.round((Math.min(step, STEPS.length) / STEPS.length) * 100);
  const label = failed ? "No response from orch serve" : done ? "Ready · opening your projects" : STEPS[step].t + "…";
  return (
    <div key={run + mode + String(reduced)} className={"sp" + (reduced ? " sp-static" : "")} role="status" aria-live="polite" aria-busy={!done && !failed && mode !== "token"}>
      <div className="sp-center">
        <div className="sp-brand" aria-label="Orch Studio">
          <SplashMark size={84} />
          <div className="sp-word"><img className="sp-orch" src={LOGO} alt="" /><img className="sp-studio" src={LOGO} alt="" /></div>
        </div>
        {mode !== "token" && !failed && <div className="sp-prog">
          <div className="sp-track" role="progressbar" aria-label="Starting Orch Studio" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><div className="sp-fill" style={{ width: pct + "%" }} /></div>
          <div className="sp-line"><span>{label}</span><span className="om-n" style={{ fontFamily: mono }}>{Math.min(step + (done ? 0 : 1), STEPS.length)}/{STEPS.length}</span></div>
        </div>}
        {failed && <div className="sp-card" role="alert">
          <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
            <span className="sp-ic sp-ic-bad"><Ico n="wifioff" s={18} /></span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 650, color: C.text }}>I couldn't get through to the orchid.</div>
              <div style={{ fontSize: 13, color: C.muted, marginTop: 2 }}>The server did not respond at 127.0.0.1:4317. He could have been locked in the terminal.</div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
            <button ref={retryRef} type="button" className="sp-btn sp-primary" onClick={onRetry}><Ico n="refresh" s={15} />Tentar de novo</button>
            <button type="button" className="sp-btn sp-ghost" aria-expanded={details} aria-controls="sp-det" onClick={() => setDetails(!details)}>Ver detalhes<span className="sp-chev" data-open={details ? "1" : "0"}><Ico n="chevdown" s={15} /></span></button>
          </div>
          {details && <pre id="sp-det" className="sp-pre" style={{ fontFamily: mono }}>{"GET /api/session \u2192 net::ERR CONNECTION REFUSED\\antatives: 3 \u00b7 last at 15:36 (UTC-3)\\n\\nIn the project terminal, turn:\\n orchid serves\\ne open the link it shows."}</pre>}
        </div>}
        {mode === "token" && <div className="sp-card">
          <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
            <span className="sp-ic"><Ico n="key" s={18} /></span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 650, color: C.text }}>Abra o link que o orch serve mostrou no terminal</div>
              <div style={{ fontSize: 13, color: C.muted, marginTop: 2 }}>He brings the key Fogoi for this session, and only whoever opened the server has that link. This tab doesn't have a key.</div>
            </div>
          </div>
          <div className="sp-cmd" style={{ fontFamily: mono }}><span style={{ color: C.faint }}>$</span> orch serve<span style={{ marginLeft: "auto", color: C.faint }}>http://127.0.0.1:4317/#token=…</span></div>
        </div>}
      </div>
      <div className="sp-foot" style={{ fontFamily: mono }}>orch 2.12.0</div>
    </div>
  );
}
const SPLASH_CSS = ".sp{position:relative;height:440px;border-radius:18px;overflow:hidden;border:1px solid #2e3860;background:radial-gradient(42% 38% at 50% 44%,#8b7bff2e,transparent 70%),radial-gradient(70% 60% at 50% 120%,#5b6cff1a,transparent),#070a16;color:#f7f8fc;display:flex;align-items:center;justify-content:center;color-scheme:dark}.sp-center{display:flex;flex-direction:column;align-items:center;gap:26px;width:min(420px,88%)}.sp-brand{display:flex;align-items:center;gap:16px}.sp-word{position:relative;width:268px;height:59px}.sp-word img{position:absolute;inset:0;width:100%;height:100%;display:block}.sp-orch{clip-path:inset(0 58.7% 0 0);animation:sp-up .3s .46s ease-out both}.sp-studio{clip-path:inset(0 0 0 41.2%);-webkit-mask-image:linear-gradient(100deg,#000 0 40%,transparent 60%);mask-image:linear-gradient(100deg,#000 0 40%,transparent 60%);-webkit-mask-size:300% 100%;mask-size:300% 100%;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;-webkit-mask-position:0 0;mask-position:0 0;animation:sp-brush .5s .72s cubic-bezier(.55,.1,.3,1) both}@keyframes sp-brush{from{-webkit-mask-position:100% 0;mask-position:100% 0}to{-webkit-mask-position:0 0;mask-position:0 0}}@keyframes sp-up{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:none}}@keyframes sp-in{from{opacity:0}to{opacity:1}}.sp .sp-mark{animation:sp-tile .42s ease-out both;filter:drop-shadow(0 10px 30px #8b7bff40)}@keyframes sp-tile{from{opacity:0;transform:scale(.88)}to{opacity:1;transform:none}}.sp .sp-tr path{stroke-dasharray:1;animation:sp-draw .55s .1s ease-out both}@keyframes sp-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}.sp .sp-halo{animation:sp-h .3s .34s ease-out both}@keyframes sp-h{from{opacity:0}to{opacity:.45}}.sp .sp-dots,.sp .sp-link{animation:sp-in .3s .3s ease-out both}.sp .sp-a,.sp .sp-b,.sp .sp-g{transform-box:fill-box;transform-origin:20% 50%;animation:sp-light .26s ease-out both}.sp .sp-a{animation-delay:.16s}.sp .sp-b{animation-delay:.27s}.sp .sp-g{animation-delay:.38s}@keyframes sp-light{from{opacity:0;transform:scale(.86)}to{opacity:1;transform:none}}.sp-prog{width:100%;display:flex;flex-direction:column;gap:10px;animation:sp-in .25s 1.1s ease-out both}.sp-track{height:3px;border-radius:2px;background:#ffffff14;overflow:hidden}.sp-fill{height:100%;border-radius:2px;background:linear-gradient(90deg,#8b7bff,#5b6cff);transition:width .12s linear}.sp-line{display:flex;justify-content:space-between;font-size:12.5px;color:#c5cbe0}.sp-card{width:100%;padding:16px;border-radius:14px;border:1px solid #2e3860;background:rgba(24,31,60,.72);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);animation:sp-up .2s ease-out both;text-align:left}.sp-ic{width:36px;height:36px;border-radius:10px;display:grid;place-items:center;flex:none;background:#1c2444;color:#e3e7f3;border:1px solid #3a4570}.sp-ic-bad{background:#f8717118;color:#fca5a5;border-color:#f8717140}.sp .sp-btn{height:36px;padding:0 14px;border-radius:10px;font-weight:600;font-size:13px;display:inline-flex;align-items:center;gap:7px;cursor:pointer;font-family:inherit}.sp .sp-primary{border:0;background:linear-gradient(135deg,#8b7bff,#5b6cff)!important;color:#fff!important;box-shadow:0 6px 20px -6px #7c6cffb3}.sp .sp-ghost{border:1px solid #2e3860!important;background:transparent!important;color:#f7f8fc!important}.sp .sp-ghost:hover{background:#ffffff0d!important}.sp .sp-btn:focus-visible{outline:2px solid #c5cbe0;outline-offset:2px}.sp-chev{display:inline-grid;transition:transform .15s}.sp-chev[data-open='1']{transform:rotate(180deg)}.sp-pre{margin:12px 0 0;padding:12px;border-radius:10px;background:#0b1020;border:1px solid #2e3860;font-size:12px;line-height:1.55;color:#e3e7f3;white-space:pre-wrap}.sp-cmd{margin-top:14px;display:flex;gap:8px;align-items:center;padding:9px 12px;border-radius:10px;background:#0b1020;border:1px solid #2e3860;font-size:12.5px;color:#e3e7f3;overflow:hidden;white-space:nowrap}.sp-foot{position:absolute;bottom:14px;left:0;right:0;text-align:center;font-size:11.5px;color:#b4bcd6;animation:sp-in .3s 1.1s both}.sp-static *,.sp-static{animation:none!important;transition:none!important}@media (prefers-reduced-motion:reduce){.sp *,.sp{animation:none!important;transition:none!important}}";
function SplashDemo() {
  const theme = useGrokTheme();
  const [mode, setMode] = useState<SplashMode>("ok");
  const [run, setRun] = useState(0);
  const [motion, setMotion] = useState<"normal" | "reduzido">("normal");
  const sysReduced = typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const reduced = motion === "reduzido" || sysReduced;
  return (
    <div>
      <style>{SPLASH_CSS}</style>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, marginBottom: 12 }}>
        <Segmented<SplashMode> options={[{ value: "ok", label: "Iniciando" }, { value: "erro", label: "Server not responding" }, { value: "token", label: "Missing session key" }]} value={mode} onChange={(v: SplashMode) => { setMode(v); setRun(run + 1); }} />
        <Segmented<"normal" | "reduzido"> options={[{ value: "normal", label: "Normal motion" }, { value: "reduzido", label: "Reduced motion" }]} value={motion} onChange={(v: "normal" | "reduzido") => { setMotion(v); setRun(run + 1); }} />
        <CanvasButton label="Reproduzir" icon="play" onClick={() => setRun(run + 1)} />
      </div>
      <Splash mode={mode} reduced={reduced} run={run} onRetry={() => { setMode("ok"); setRun(run + 1); }} mono={theme.font.mono} />
    </div>
  );
}

// ------------------------------------------------------------------ project screen
type PScn = "decisoes" | "agentes" | "emdia" | "erro" | "semmeus" | "ligar" | "semclaude" | "setup" | "pronto" | "doctor" | "carregando";
type Col = "agent" | "you" | "waiting" | "homolog" | "done";
interface PCard { id: string; type: "feature" | "bug" | "hotfix"; title: string; phase: number; col: Col; status: string; when: string; criteria: number; tests: [number, number] | null; findings: number; cost: number; bad?: boolean; owner: Owner }
interface PDec { id: string; title: string; phase: string; ask: string; age: string; detail: string; cta: string }
const PHASES = ["Refinement", "Technical analysis", "Test plan", "Development plan", "Prompts", "Implementation", "Code review and tests", "Verdict", "Staging", "Production"];
const COLS: { k: Col; t: string; ic: string; color: string; empty: string; hint: string; wip?: number }[] = [
  { k: "agent", t: "Agents running", ic: "bot", color: "#60a5fa", empty: "No agents running", hint: "When an agent starts, the card appears here.", wip: 2 },
  { k: "you", t: "Needs you", ic: "hand", color: "#f5a524", empty: "Nothing waiting on you", hint: "Decisions and errors show up here first." },
  { k: "waiting", t: "Ready to continue", ic: "play", color: "#8a93b8", empty: "Nothing idle", hint: "Cards ready for the next step stay here." },
  { k: "homolog", t: "In staging", ic: "flask", color: "#8a93b8", empty: "Nothing in staging", hint: "What the team validates before production." },
  { k: "done", t: "Shipped", ic: "rocket", color: "#4ade80", empty: "Nothing shipped yet", hint: "Cards in production for the sprint stay here." },
];
const TCOLS: { k: PCard["type"]; t: string; ic: string; empty: string; hint: string }[] = [
  { k: "feature", t: "Features", ic: "sparkle", empty: "No features", hint: "New product capabilities." },
  { k: "bug", t: "Bugs", ic: "bug", empty: "Nenhum bug", hint: "Defects open or in correction." },
  { k: "hotfix", t: "Hotfixes", ic: "bolt", empty: "Nenhum hotfix", hint: "\u00e2nio. Urgent corrections in production a\u00e7\u00facar." },
];
// The side strip of the card is the status rating: amber needs you, red error, blue spinning agent, green delivered, neutral stopped or waiting.
type Kind = "bad" | "you" | "agent" | "ok" | "idle";
const KIND_C: Record<Kind, string> = { bad: "#f87171", you: "#f5a524", agent: "#60a5fa", ok: "#4ade80", idle: "#8a93b8" };
const KIND_INK: Record<Kind, string> = { bad: "#fca5a5", you: "#f5c46a", agent: "#93c5fd", ok: "#86efac", idle: "#c5cbe0" };
const LEGEND: [string, string][] = [["#f5a524", "Needs you"], ["#60a5fa", "Agente rodando"], ["#4ade80", "Entregue"], ["#f87171", "With errors"], ["#8a93b8", "Stopped or waiting"]];
type Owner = "WL" | "AR" | "CM";
const OWNERS: Record<Owner, { name: string; email: string; ex: boolean }> = {
  WL: { name: "Wellintton Lisboa", email: "Wellintton's git email", ex: false },
  AR: { name: "Alex Ribeiro", email: "alex.ribeiro@exemplo.com", ex: true },
  CM: { name: "Camila Moraes", email: "camila.moraes@exemplo.com", ex: true },
};
const ownerLabel = (o: Owner) => o === "WL" ? "Dono: Wellintton Lisboa (você)" : "Dono: " + OWNERS[o].name + " (colega de exemplo) · " + OWNERS[o].email;
function pcards(s: PScn): PCard[] {
  const c31: PCard = { id: "31", type: "feature", title: "Add two numbers", phase: 0, col: "you", status: "2 refinement questions need you", when: "4 hours ago", criteria: 3, tests: null, findings: 0, cost: 0.04, owner: "WL" };
  const c32: PCard = { id: "32", type: "bug", title: "Export report to CSV", phase: 1, col: "agent", status: "Technical analysis · lendo report/export.py", when: "04:12", criteria: 2, tests: null, findings: 0, cost: 0.06, owner: "AR" };
  const c33: PCard = { id: "33", type: "feature", title: "Pagamento por Pix", phase: 8, col: "homolog", status: "Validate in staging", when: "1 hour ago", criteria: 5, tests: [14, 14], findings: 0, cost: 0.31, owner: "CM" };
  const c34: PCard = { id: "34", type: "hotfix", title: "Corrigir arredondamento", phase: 0, col: "waiting", status: "Ready to refine · S1", when: "2 days ago", criteria: 0, tests: null, findings: 0, cost: 0, owner: "WL" };
  const c35: PCard = { id: "35", type: "feature", title: "Create Location", phase: 0, col: "waiting", status: "Draft created", when: "2 days ago", criteria: 0, tests: null, findings: 0, cost: 0, owner: "AR" };
  const extra: PCard[] = [
    { id: "36", type: "feature", title: "Monthly customer usage report, with period and export filters", phase: 3, col: "waiting", status: "Test plan aprovado · pronto para implementar", when: "5 hours ago", criteria: 4, tests: null, findings: 0, cost: 0.08, owner: "WL" },
    { id: "37", type: "bug", title: "Fix interest calculation", phase: 5, col: "agent", status: "Implementation · tarefa 1 de 4", when: "02:35", criteria: 2, tests: [2, 6], findings: 0, cost: 0.05, owner: "CM" },
    { id: "38", type: "feature", title: "Notifications por e-mail", phase: 9, col: "done", status: "In production since yesterday", when: "ontem", criteria: 3, tests: [9, 9], findings: 0, cost: 0.22, owner: "WL" },
    { id: "39", type: "hotfix", title: "Adjust time zone in extract", phase: 2, col: "waiting", status: "Diagnosis ready · test plan next", when: "1 day ago", criteria: 1, tests: null, findings: 0, cost: 0.03, owner: "CM" },
    { id: "40", type: "feature", title: "Painel de auditoria", phase: 7, col: "waiting", status: "Code review done · verdict next", when: "4 hours ago", criteria: 4, tests: [7, 7], findings: 0, cost: 0.17, owner: "AR" },
  ];
  const withExtra = (a: PCard[]) => [...a, ...extra];
  if (s === "semmeus") return [...[c31, { ...c32, col: "waiting" as Col, status: "Analysis done · test plan next", when: "3 hours ago" }, { ...c33, col: "done" as Col, phase: 9, status: "In production since yesterday", when: "ontem" }, c34, c35, ...extra].map((c) => c.owner === "WL" ? { ...c, owner: (c.id === "34" || c.id === "38" ? "CM" : "AR") as Owner } : c)];
  if (s === "erro") return withExtra([c31, { ...c32, col: "you", phase: 6, bad: true, status: "Agent stopped · 3 tests failed", when: "6 minutes ago", tests: [11, 14] }, { ...c33, col: "homolog", status: "Waiting for Camila's validation", when: "1 hour ago" }, c34, c35]);
  if (s === "agentes") return withExtra([{ ...c31, col: "agent", status: "Refinement \u00b7 writing the criteria", when: "01:48" }, c32, { ...c34, col: "agent", phase: 5, status: "Implementation · tarefa 2 de 3", when: "07:30", criteria: 2, tests: [3, 5], cost: 0.09 }, { ...c33, status: "Ana validated under approval" }, c35]);
  if (s === "emdia" || s === "ligar" || s === "semclaude" || s === "setup" || s === "pronto") return withExtra([{ ...c31, col: "waiting", status: "Refinement approved \u00b7 ready for analysis" }, { ...c32, col: "waiting", status: "Analysis done · test plan next", when: "3 hours ago" }, { ...c33, col: "done", phase: 9, status: "In production since yesterday", when: "ontem" }, c34, c35]);
  return withExtra([c31, c32, c33, c34, c35]);
}
function pdecs(s: PScn): PDec[] {
  if (s !== "decisoes" && s !== "erro") return [];
  return [
    ...(s === "erro" ? [{ id: "32", title: "Export report to CSV", phase: "Code review and tests", ask: "View agent error", age: "6 minutes ago", detail: "O agente parou depois de 3 tentativas: 3 de 14 testes continuam falhando em report/export.py. Veja o log e decida se ele tenta de novo ou se você assume.", cta: "Ver o erro" }] : []),
    { id: "33", title: "Pagamento por Pix", phase: "Staging", ask: "Validate in staging", age: "1 hour ago", detail: "14 out ofinstantaneamente tests coming through, no open findings. You need to check QR Code in the approval environment and approve the go to production.", cta: "Validate staging" },
    { id: "31", title: "Add two numbers", phase: "Refinement", ask: "Answer 2 questions", age: "4 hours ago", detail: "The agent asks whether the sum accepts negative numbers and how many decimal places to show.", cta: "Answer questions" },
  ];
}
const PRAIL: [string, string, string][] = [["folder", "Projects", "All projects on this machine"], ["home", "Home e cards", "Project board and what needs you"], ["flag", "Sprints", "Today's sprint and past sprints"], ["filecode", "Project files", "Code, changes, and git"], ["chat", "Agent sessions", "Claude Code conversations outside a card"], ["book", "Project knowledge", "ADRs, rules, and memories"]];
const SU_CSS = ".om .su{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;align-items:stretch}.om .su-i{display:flex;flex-direction:column;gap:12px;min-width:0}.om .su-head{position:relative;display:flex;justify-content:center;height:44px;align-items:center}.om .su-node{position:relative;z-index:1;width:44px;height:44px;border-radius:22px;display:grid;place-items:center;background:#0b1020;border:1.5px solid #3a4570;color:#b4bcd6}.om .su-i[data-state=now] .su-node{border:2px solid #8b7bff;color:#f7f8fc;background:#1c2444;box-shadow:0 0 0 5px #8b7bff26}.om .su-i[data-state=done] .su-node{border-color:#4ade80;background:#1c2444;color:#86efac}.om .su-i[data-state=bad] .su-node{border:2px solid #f87171;background:#1c2444;color:#fca5a5}.om .su-line{position:absolute;top:21px;left:calc(50% + 30px);width:calc(100% + 16px - 60px);height:2px;border-radius:1px;background:#2e3860;overflow:hidden}.om .su-line>span{display:block;height:100%;background:#4ade80}.om .su-card{flex:1;display:flex;flex-direction:column;gap:6px;padding:14px;border-radius:14px;border:1px solid #2e3860;background:#151c36;min-height:168px}.om .su-i[data-state=now] .su-card{border-color:#8b7bff80}.om .su-i[data-state=bad] .su-card{border-color:#f8717150}.om .su-i[data-state=next] .su-card{opacity:.7}.om .su-act{margin-top:auto;padding-top:8px;min-height:42px;display:flex;align-items:flex-end;gap:8px;flex-wrap:wrap}@container om (max-width:900px){.om .su{grid-template-columns:minmax(0,1fr);gap:12px}.om .su-i{flex-direction:row;gap:14px}.om .su-head{height:auto;align-items:flex-start;flex:none}.om .su-line{top:50px;left:21px;width:2px;height:calc(100% + 12px - 50px)}.om .su-card{min-height:0}}";
function SetupSteps({ scn, say, mono }: { scn: "ligar" | "semclaude" | "setup" | "pronto"; say: (m: string) => void; mono: string }) {
  const now = scn === "pronto" ? 4 : scn === "setup" ? 1 : 0;
  const S: { ic: string; t: string; d: string; cta: string; done: string; next: string }[] = [
    { ic: "bot", t: "Connect Claude Code", d: scn === "semclaude" ? "Claude Code is not installed on this machine. Install with: curl -fsSL https://claude.ai/install.sh | bash" : "Creates CLAUDE.md and .claude/ with skills, subagents, and workflow permissions.", cta: scn === "semclaude" ? "Check again" : "Connect Claude Code", done: "CLAUDE.md e .claude/ criados", next: "criar o CLAUDE.md" },
    { ic: "sparkle", t: "Analyze project", d: scn === "setup" ? "The init skill is reading the code and fills AGENTS.md and .orch/context/. This takes a few minutes." : "Fills AGENTS.md (architecture, conventions) so agents understand the project before writing.", cta: "See what it is reading", done: "AGENTS.md e contexto prontos", next: "read code" },
    { ic: "pulse", t: "Check health", d: "Doctor checks git, Orch Studio version, and context. Mandatory items block agents.", cta: "Run doctor", done: "Doctor em dia", next: "rodar o doctor" },
    { ic: "rocket", t: "Ready for agents", d: "Cards and sessions unlocked. The first card can start with refinement.", cta: "Create the first card", done: "Cards and sessions released", next: "criar o primeiro card" },
  ];
  return (
    <section aria-label="Prepare project" style={{ ...panel, padding: "20px 20px 22px", display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 300px", minWidth: 0 }}><div style={{ ...ttl, fontSize: 16 }}>{scn === "pronto" ? "Projeto pronto para os agentes" : scn === "semclaude" ? "Falta o Claude Code" : scn === "setup" ? "Preparing the project \u00b7 reading the code" : "Prepare project para os agentes"}</div><div style={{ fontSize: 12.5, color: C.muted }}>{scn === "pronto" ? "All right. The table below already accepts cards and sessions." : "Four steps. Meanwhile, cards and sessions wait; the rest of the studio works."}</div></div>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, height: 24, padding: "0 9px", borderRadius: 12, border: "1px solid " + (scn === "semclaude" ? "#f8717150" : scn === "pronto" ? "#4ade8048" : scn === "setup" ? "#60a5fa50" : "#3a4570"), color: scn === "semclaude" ? "#fca5a5" : scn === "pronto" ? C.okInk : scn === "setup" ? C.agentInk : C.text2, fontSize: 12, fontWeight: 550 }}><span className={scn === "setup" ? "om-pulse" : ""} style={{ width: 7, height: 7, borderRadius: 4, background: scn === "semclaude" ? C.bad : scn === "pronto" ? C.ok : scn === "setup" ? C.agent : "#8a93b8" }} />{scn === "pronto" ? "4 de 4" : scn === "setup" ? "etapa 2 de 4" : "etapa 1 de 4"}</span>
      </div>
      <ol className="su" aria-label="Etapas do preparo">
        {S.map((st, i) => { const state = scn === "semclaude" && i === 0 ? "bad" : i < now ? "done" : i === now ? "now" : "next"; return (
          <li key={st.t} className="su-i" data-state={state} aria-current={state === "now" || state === "bad" ? "step" : undefined}>
            <div className="su-head">
              <span className="su-node" aria-hidden="true">{state === "done" ? <Ico n="check" s={18} c={C.okInk} /> : state === "bad" ? <Ico n="alert" s={18} c="#fca5a5" /> : <Ico n={st.ic} s={18} />}</span>
              {i < S.length - 1 && <span className="su-line" aria-hidden="true"><span style={{ width: i < now ? "100%" : "0%" }} /></span>}
            </div>
            <div className="su-card">
              <div style={{ fontSize: 11.5, fontWeight: 600, letterSpacing: ".04em", textTransform: "uppercase", color: state === "done" ? C.okInk : state === "bad" ? "#fca5a5" : state === "now" ? C.text2 : C.faint }}>Etapa {i + 1}{state === "done" ? " · feita" : state === "bad" ? " · travada" : state === "now" ? (scn === "setup" ? " · rodando" : " · agora") : ""}</div>
              <div style={{ ...ttl, fontSize: 15 }}>{st.t}</div>
              <div style={{ fontSize: 12.5, color: C.muted, lineHeight: 1.45 }}>{st.d}</div>
              {state === "now" && scn === "setup" && i === 1 && <div style={{ fontFamily: mono, fontSize: 11.5, color: C.text2, background: C.bg, border: "1px solid " + C.line, borderRadius: 10, padding: "8px 10px", lineHeight: 1.6 }}>{"16:11  escreveu .orch/context/stack.md\n16:12  lendo testes…"}</div>}
              <div className="su-act">
                {state === "now" || state === "bad" ? <>
                  <button type="button" className="om-b" onClick={() => say(st.cta)} style={bs("linear-gradient(135deg,#7c4dff,#6a5cff)", "#fff", { height: 34, justifyContent: "center" })}>{st.cta}</button>
                  {state === "bad" && <button type="button" className="om-b" onClick={() => say("Comando copiado")} style={bs("transparent", C.text, { height: 34, border: "1px solid " + C.line2 })}>Copiar comando</button>}
                  {state === "now" && scn === "setup" && i === 1 && <button type="button" className="om-b" onClick={() => say("For analysis")} style={bs("transparent", C.text, { height: 34, border: "1px solid " + C.line2 })}>Parar</button>}
                </> : state === "done" ? <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, color: C.okInk }}><Ico n="check" s={14} c={C.okInk} />{st.done}</span> : <span style={{ fontSize: 12.5, color: C.faint }}>Depois: {st.next}</span>}
              </div>
            </div>
          </li>); })}
      </ol>
    </section>
  );
}
const LEGEND_KB: LegendItem[] = [
  { c: KIND_C.you, ink: KIND_INK.you, t: "Needs you", d: "There's a decision or pending action. The card needs you to follow." },
  { c: KIND_C.bad, ink: KIND_INK.bad, t: "With errors", d: "An agent stopped making a mistake and no one took it senhora." },
  { c: KIND_C.agent, ink: KIND_INK.agent, t: "Agente rodando", d: "There are agents working and nothing is waiting for you." },
  { c: KIND_C.ok, ink: KIND_INK.ok, t: "Entregue", d: "Card complete and delivered." },
  { c: KIND_C.idle, ink: KIND_INK.idle, t: "Stopped or waiting", d: "Sem atividade agora, na fila ou aguardando." },
];
const KIND_NAME: Record<Kind, string> = { you: "Needs you", bad: "With errors", agent: "Agente rodando", ok: "Entregue", idle: "Stopped or waiting" };
const KB_PEOPLE: Person[] = [{ id: "WL", name: "Wellintton Lisboa", me: true }, { id: "AR", name: "Alex Ribeiro", ex: true }, { id: "CM", name: "Camila Moraes", ex: true }, { id: "BC", name: "Bruno Castro", ex: true }, { id: "DS", name: "Daniel Souza", ex: true }, { id: "EL", name: "Eduarda Lima", ex: true }, { id: "FR", name: "Felipe Rocha", ex: true }, { id: "GN", name: "Gabriela Nunes", ex: true }, { id: "HA", name: "Henrique Alves", ex: true }, { id: "IM", name: "Isabela Martins", ex: true }, { id: "JR", name: "Joao Pedro Reis", ex: true }, { id: "LC", name: "Larissa Cardoso", ex: true }, { id: "MD", name: "Marcos Vinicius Dias", ex: true }, { id: "NF", name: "Natalia Freitas", ex: true }, { id: "OB", name: "Otavio Barros", ex: true }, { id: "PG", name: "Patricia Gomes", ex: true } ];
function ProjectMockup() {
  const theme = useGrokTheme();
  const mono = theme.font.mono;
  const [scn, setScn] = useState<PScn>("decisoes");
  const [view, setView] = useState<"quadro" | "lista">("quadro");
  const [group, setGroup] = useState<"estado" | "tipo">("estado");
  const [q, setQ] = useState("");
  const [tf, setTf] = useState<"all" | PCard["type"]>("all");
  const [who, setWho] = useState<string[]>([]);
  const kbSearch = useRef<HTMLInputElement>(null);
  const [sf, setSf] = useState<"all" | Kind>("all");
  const [drag, setDrag] = useState(false);
  const [own, setOwn] = useState<"meus" | "todos">("meus");
  const [openDec, setOpenDec] = useState<string | null>("33");
  const [top, setTop] = useState<TopOpen>("");
  const [toast, setToast] = useState("");
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(""), 2200); return () => clearTimeout(t); }, [toast]);
  const say = (m: string) => setToast(m);
  const pick = (v: PScn) => { setScn(v); setOpenDec(v === "decisoes" ? "33" : v === "erro" ? "32" : null); setTop(""); };
  const cards = pcards(scn);
  const decs = pdecs(scn);
  const loading = scn === "carregando";
  const agents = loading || scn === "doctor" ? 0 : cards.filter((c) => c.col === "agent").length;
  const waiting = decs.length;
  const homolog = cards.filter((c) => c.col === "homolog").length;
  const shipped = cards.filter((c) => c.col === "done").length;
  const cost = cards.reduce((s, c) => s + c.cost, 0);
  const need = (c: PCard) => c.col === "you" || decs.some((d) => d.id === c.id);
  const kind = (c: PCard): Kind => c.bad ? "bad" : need(c) ? "you" : c.col === "agent" ? "agent" : c.col === "done" ? "ok" : "idle";
  const tone = (c: PCard) => KIND_C[kind(c)];
  const toneInk = (c: PCard) => KIND_INK[kind(c)];
  const baseCards = cards.filter((c) => (tf === "all" || c.type === tf) && (who.length === 0 || who.includes(c.owner)) && (!q || (c.id + " " + c.title).toLowerCase().includes(q.toLowerCase())));
  const ownCards = baseCards.filter((c) => own === "todos" || c.owner === "WL");
  const shownCards = ownCards.filter((c) => sf === "all" || kind(c) === sf);
  const sfCount = (k: Kind) => ownCards.filter((c) => kind(c) === k).length;
  const nMine = baseCards.filter((c) => c.owner === "WL").length;
  const nAll = baseCards.length;
  const noMine = own === "meus" && !loading && cards.length > 0 && !cards.some((c) => c.owner === "WL");
  const colleagueBad = cards.filter((c) => c.owner !== "WL" && kind(c) === "bad");
  const colleagueYou = cards.filter((c) => c.owner !== "WL" && kind(c) === "you");
  const kpi = (label: string, value: string, sub: string, color: string, dot: string) => (
    <div key={label} style={{ ...panel, flex: "1 1 150px", minWidth: 0, height: 112, overflow: "hidden", boxShadow: stripOf(dot === C.you ? C.you : dot === C.agent ? C.agent : dot === C.ok ? C.ok : "#8a93b8"), padding: "14px 16px 14px 18px", display: "flex", flexDirection: "column", gap: 2 }}>
      <span style={{ display: "flex", alignItems: "center", gap: 7, ...ttl, fontSize: 12.5, minWidth: 0 }}><span style={{ width: 7, height: 7, borderRadius: 4, background: dot, flex: "none" }} /><span className="om-ell" style={{ minWidth: 0 }}>{label}</span></span>
      <b className="om-n" style={{ fontSize: 26, fontWeight: 700, letterSpacing: "-0.02em", color }}>{value}</b>
      <span className="om-ell" style={{ fontSize: 12, color: C.faint }}>{sub}</span>
    </div>
  );
  const kcard = (c: PCard, src = false) => {
    const k = kind(c);
    const st = k === "you" ? <span className="kb-need"><Ico n="hand" s={11} />Needs you</span> : k === "bad" ? <span className="kb-need kb-bad"><Ico n="alert" s={11} />With errors</span> : k === "agent" ? <span className="om-pulse" style={{ width: 7, height: 7, borderRadius: 4, background: C.agent, flex: "none" }} /> : <span style={{ width: 7, height: 7, borderRadius: 4, background: KIND_C[k], flex: "none" }} />;
    return (
      <article key={c.id} className={"kb-card" + (src ? " kb-src" : "")} tabIndex={0} aria-label={"Card " + c.id + ": " + c.title} title={"Faixa: " + KIND_NAME[k]} style={{ ["--st"]: KIND_C[k] } as CSSProperties} onClick={() => say("Abre /p/orch-demo-75593e/c/" + c.id + (c.col === "agent" ? "/live" : ""))} onKeyDown={(e: KeyboardEvent<HTMLElement>) => { if (e.key === "Enter") say("Abre o card " + c.id); }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, height: 22, fontSize: 12, flex: "none" }}>
          <TypeChip type={c.type} />
          <span style={{ fontFamily: mono, color: C.text2 }}>{c.id}</span>
          <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 6 }}>{c.col === "agent" && <span className="kb-ag" title="Agente trabalhando"><Ico n="bot" s={13} /></span>}<span className="kb-av" title={ownerLabel(c.owner)} aria-label={ownerLabel(c.owner)}>{c.owner}</span></span>
        </div>
        <div className="kb-ttl" title={c.title}>{c.title}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: "none" }}>
          <StepBar phase={c.phase} color={KIND_C[k]} />
          <div title={c.status} style={{ display: "flex", alignItems: "center", gap: 7, height: 20, minWidth: 0, fontSize: 12, color: KIND_INK[k] }}>{st}<span className="om-ell" style={{ minWidth: 0 }}>{c.status}</span></div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "50px 30px minmax(0, 1fr) auto", columnGap: 8, alignItems: "center", borderTop: "1px solid " + C.line, paddingTop: 7, marginTop: "auto", fontSize: 12, color: C.muted, flex: "none" }}>
          <span title="Testes" style={{ display: "inline-flex", gap: 4, alignItems: "center", color: c.tests && c.tests[0] === c.tests[1] ? C.okInk : C.muted }}><Ico n="testtube" s={13} />{c.tests ? c.tests[0] + "/" + c.tests[1] : "–"}</span>
          <span title="Acceptance criteria" style={{ display: "inline-flex", gap: 4, alignItems: "center" }}><Ico n="target" s={13} />{c.criteria || "–"}</span>
          <span className="om-ell om-n" title={"Last activity:" + c.when} style={{ color: C.faint }}>{c.when.replace("there", "").replace(" dias", " d").replace(" dia", " d")}</span>
          <span className="om-n" title="Custo de IA" style={{ whiteSpace: "nowrap", minWidth: 52, textAlign: "right" }}>{usd(c.cost)}</span>
        </div>
      </article>
    );
  };
  const bcols = group === "estado"
    ? COLS.map((col) => ({ k: col.k as string, t: col.t, ic: col.ic, color: col.color, empty: col.empty, hint: col.hint, wip: col.wip, cs: shownCards.filter((c) => c.col === col.k) }))
    : TCOLS.map((t) => ({ k: t.k as string, t: t.t, ic: t.ic, color: "#8a93b8", empty: t.empty, hint: t.hint, wip: undefined as number | undefined, cs: shownCards.filter((c) => c.type === t.k) }));
  const dragSrc = drag && group === "estado" && view === "quadro" ? shownCards.find((c) => c.col === "waiting") : undefined;
  const dropIdx = bcols.findIndex((b) => b.k === "agent");
  const fchip = (on: boolean): CSSProperties => ({ height: 36, padding: "0 12px", borderRadius: 18, border: "1px solid " + (on ? C.violet : C.line2), background: on ? "#8b7bff22" : "transparent", color: on ? C.text : C.muted, fontSize: 13, fontWeight: 550, display: "inline-flex", alignItems: "center", gap: 6, flex: "none", cursor: "pointer" });
  const decRow = (d: PDec) => {
    const open = openDec === d.id;
    const toggle = () => setOpenDec(open ? null : d.id);
    return (
      <div key={d.id} className={"om-dec" + (open ? " om-dec-open" : "")} style={{ borderTop: "1px solid " + C.line, boxShadow: stripOf(cards.find((x) => x.id === d.id)?.bad ? "#f87171" : C.you) }}>
        <div className="om-dec-top pj-dec-top" role="button" tabIndex={0} aria-expanded={open} aria-controls={"pj-dec-" + d.id} onClick={toggle}
             onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } }}>
          <span style={{ fontFamily: mono, fontSize: 12, color: cards.find((x) => x.id === d.id)?.bad ? "#fca5a5" : C.youInk }}>{d.id}</span>
          <span style={{ fontWeight: 600, minWidth: 0, display: "flex", alignItems: "center", gap: 8 }}><TypeChip type={cards.find((x) => x.id === d.id)?.type || "feature"} /><span className="om-ell" style={{ minWidth: 0 }}>{d.title}</span></span>
          <span className="om-ell" style={{ fontSize: 12, color: C.muted }}>{d.phase}</span>
          <span className="om-ell" style={{ fontSize: 13, color: cards.find((x) => x.id === d.id)?.bad ? "#fca5a5" : C.youInk, fontWeight: 550 }}>{d.ask}</span>
          <span className="om-n" style={{ fontSize: 12, color: C.faint, justifySelf: "end" }}>{d.age}</span>
          <span className="om-dec-chev" style={{ transform: open ? "rotate(90deg)" : "none", transition: "transform .15s ease" }}><Ico n="chev" s={16} /></span>
        </div>
        {open && <div id={"pj-dec-" + d.id} className="om-dec-detail" style={{ paddingLeft: 82 }}>
          <span style={{ flex: "1 1 320px", fontSize: 13, color: C.text2 }}>{d.detail}</span>
          <button type="button" className="om-b" onClick={() => say("Abre o card " + d.id + " na etapa " + d.phase)} style={bs(C.you, "#1a1206", { height: 36 })}>{d.cta}</button>
          <button type="button" className="om-b" onClick={() => say("Abre o card " + d.id)} style={bs("transparent", C.text, { height: 36, border: "1px solid " + C.line2 })}>Abrir card</button>
        </div>}
      </div>
    );
  };
  const live = cards.filter((c) => c.col === "agent");
  const isSetup = scn === "ligar" || scn === "semclaude" || scn === "setup" || scn === "pronto";
  const blocked = isSetup && scn !== "pronto";
  const sep = <span aria-hidden="true" style={{ width: 1, height: 12, background: C.line2, margin: "0 12px", flex: "none", display: "inline-block" }} />;
  return (
    <div>
      <style>{CSS + PJ_CSS + TB_CSS + SU_CSS + KB_CSS + DS_CSS + LG_CSS + SG_CSS + FF_CSS + PC_CSS + DOC_CSS}</style>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, marginBottom: 12 }}>
        <Segmented<PScn> options={[{ value: "decisoes", label: "With decisions" }, { value: "agentes", label: "Agents running" }, { value: "emdia", label: "Tudo em dia" }, { value: "erro", label: "With errors no card" }, { value: "semmeus", label: "Sem cards meus" }, { value: "ligar", label: "Preparando: ligar" }, { value: "semclaude", label: "Preparando: sem Claude Code" }, { value: "setup", label: "Preparando: analisando" }, { value: "pronto", label: "Preparando: pronto" }, { value: "doctor", label: "Doctor parado" }, { value: "carregando", label: "Carregando" }]} value={scn} onChange={pick} />
      </div>
      <div style={{ fontSize: 12.5, color: theme.text.tertiary, marginBottom: 10 }}>Cards 31 to 35 and Sprint 1 come from the orchid-demo bank. Cards 36 to 40, owners and colleagues were added as an example. Phases, times, tests and costs are illustrative.</div>
      <div className="om" onClick={() => setTop("")} style={{ position: "relative", background: "radial-gradient(60% 35% at 85% -8%, #8b7bff26, transparent)," + C.bg, color: C.text, border: "1px solid " + C.line, borderRadius: 18, overflow: "hidden", colorScheme: "dark", fontFamily: theme.font.family, fontSize: 14, lineHeight: 1.5 }}>
        <TopBar mono={mono} say={say} open={top} onOpen={(k) => { setTop(k); }} project="orch-demo" badge="OD" homeOn={true} tabs={[{ id: "33", title: "Pagamento por Pix", dot: scn === "emdia" || isSetup ? C.ok : "#8a93b8" }]} doctor={scn === "doctor" ? "bad" : isSetup && scn !== "pronto" ? "setup" : "ok"} waiting={waiting} />
        <div style={{ display: "flex", alignItems: "stretch" }}>
          <nav aria-label="Main navigation" style={{ flex: "0 0 52px", borderRight: "1px solid " + C.line, background: C.rail, display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: "14px 0" }}>
            {PRAIL.map(([ic, label, sub], i) => <span key={ic} className={"om-rail-item" + (i === 1 ? " om-rail-on" : "")} aria-label={label} title={label + " · " + sub} aria-current={i === 1 ? "page" : undefined}
              style={{ width: 36, height: 36, borderRadius: 11, display: "grid", placeItems: "center", position: "relative", cursor: "pointer", color: i === 1 ? "#fff" : C.faint, background: i === 1 ? "linear-gradient(135deg," + C.violet + "," + C.violet2 + ")" : "transparent" }}><Ico n={ic} s={18} />
              {i === 1 && waiting > 0 && <span style={{ position: "absolute", top: -4, right: -4, minWidth: 16, height: 16, borderRadius: 8, background: C.you, color: C.bg, fontSize: 10, fontWeight: 700, display: "grid", placeItems: "center", padding: "0 4px" }}>{waiting}</span>}</span>)}
            <span className="om-rail-item" aria-label="(Panting)" title="Novo (C ou S)" style={{ width: 36, height: 36, borderRadius: 11, display: "grid", placeItems: "center", color: C.faint, border: "1px dashed " + C.line2 }}><Ico n="plus" s={16} /></span>
            <span aria-hidden="true" style={{ width: 22, height: 1, background: C.line, margin: "4px 0" }} />
            <span className="om-rail-item" aria-label="Terminal" style={{ width: 36, height: 36, display: "grid", placeItems: "center", color: C.faint, position: "relative" }}><Ico n="term" s={18} /></span>
            <button type="button" className={"om-upd-btn" + (top === "upd" ? " om-on" : "")} data-state={top === "upd" ? "open" : "closed"} aria-label="Orchid update: version 2.13.0 available" aria-haspopup="dialog" aria-expanded={top === "upd"} onClick={(e) => { e.stopPropagation(); setTop(top === "upd" ? "" : "upd"); say("Opens the update panel (the same as home)"); }}><Ico n="update" s={20} force={top === "upd" ? "#4338ca" : undefined} /><span className="om-upd-dot" aria-hidden="true" /></button>
          </nav>
          <div style={{ flex: "1 1 0", minWidth: 0, padding: "22px 24px 26px", display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: 12 }}>
              <div style={{ flex: "1 1 280px", minWidth: 0 }}>
                <div style={{ ...lab }}>Saturday, December 12</div>
                <h2 style={{ margin: 0, fontSize: 28, fontWeight: 700, letterSpacing: "-0.025em" }}>orch-demo</h2>
                <div style={{ fontSize: 13, color: C.muted }}>Python · JavaScript · Sprint 1 · dia 13 de 15</div>
              </div>
              <button type="button" className="om-b" onClick={() => say("Abre o projeto no editor")} style={bs("transparent", C.text, { height: 36, border: "1px solid " + C.line2 })}><Ico n="code" s={15} />Abrir no editor</button>
              <span style={{ display: "inline-flex" }} title={blocked ? "Wait for the code readout to end" : undefined}>
                <button type="button" className="om-b" disabled={blocked} onClick={() => say("Opens the New Card dialog (C)")} style={bs("linear-gradient(135deg,#7c4dff,#6a5cff)", "#fff", { height: 36, borderRadius: "10px 0 0 10px", opacity: blocked ? 0.5 : 1, cursor: blocked ? "not-allowed" : "pointer" })}><Ico n="plus" s={15} />Novo card</button>
                <button type="button" className="om-b" disabled={blocked} aria-label="More options again" onClick={() => say("Open menu: card or session")} style={bs("linear-gradient(135deg,#6a5cff,#5b6cff)", "#fff", { height: 36, padding: "0 9px", borderRadius: "0 10px 10px 0", borderLeft: "1px solid #ffffff33", opacity: blocked ? 0.5 : 1 })}><Ico n="chevdown" s={14} /></button>
              </span>
            </div>
            {scn === "doctor" ? (
              <div style={{ ...panel, padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
                <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                  <span style={{ width: 36, height: 36, borderRadius: 10, display: "grid", placeItems: "center", background: C.raised, color: "#fca5a5", border: "1px solid #f8717150", flex: "none" }}><Ico n="alert" s={18} /></span>
                  <div><div style={{ ...ttl, fontSize: 16 }}>The orchid is stopped in this project</div><div style={{ fontSize: 13, color: C.muted }}>1 Compulsory pending. The agents will be back as soon as she's settled.</div></div>
                </div>
                {[["ok", "Git Repository", "branch main, no pending changes"], ["ok", "Claude Code ligado ao projeto", "hooks do orch instalados"], ["bad", "Arquivos do Orch Studio desatualizados", "Skills and templates on 2.11; studio is on 2.12.0"], ["warn", "Contexto do projeto com 9 dias", "recommended reread code; does not lock"]].map(([k, t, d]) => (
                  <div key={t} style={{ display: "grid", gridTemplateColumns: "20px minmax(0,1fr) auto", alignItems: "center", columnGap: 10, padding: "10px 12px", borderRadius: 10, border: "1px solid " + C.line, background: C.panel2 }}>
                    <span style={{ color: k === "ok" ? C.okInk : k === "bad" ? "#fca5a5" : C.youInk, display: "grid" }}><Ico n={k === "ok" ? "check" : k === "bad" ? "x" : "alert"} s={16} /></span>
                    <span style={{ minWidth: 0 }}><span style={{ fontWeight: 600 }}>{t}</span><span style={{ display: "block", fontSize: 12, color: C.faint }}>{d}</span></span>
                    {k === "bad" ? <button type="button" className="om-b" onClick={() => say("Roda orch doctor --fix files")} style={bs("linear-gradient(135deg," + C.violet + "," + C.violet2 + ")", "#fff", { height: 32 })}>Atualizar os arquivos</button> : k === "warn" ? <button type="button" className="om-b" onClick={() => say("Roda a skill init em segundo plano")} style={bs("transparent", C.text, { height: 32, border: "1px solid " + C.line2 })}>Reload code</button> : <span />}
                  </div>
                ))}
              </div>
            ) : <>
              {isSetup && <SetupSteps scn={scn as "ligar" | "semclaude" | "setup" | "pronto"} say={say} mono={mono} />}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
                {loading ? [0, 1, 2, 3, 4].map((i) => <div key={i} className="om-skel" style={{ flex: "1 1 150px", height: 92 }} />) : <>
                  {kpi("Needs you", String(waiting), waiting ? "the flow moves after each decision" : "nada esperando", C.you, C.you)}
                  {kpi("Agentes trabalhando", String(agents), live.map((c) => c.id).join(", ") || "nenhum agora", C.agentInk, C.agent)}
                  {kpi("In staging", String(homolog), cards.filter((c) => c.col === "homolog").map((c) => c.id).join(", ") || "nada validando", C.text, "#8a93b8")}
                  {kpi("Shipped", String(shipped), "in production", C.okInk, C.ok)}
                  {kpi("Custo de IA", usd(cost), "soma dos cards deste projeto", C.text, "#8a93b8")}
                </>}
              </div>
              <div className="om-cq"><div className="om-layout om-has-side">
                <div style={{ display: "flex", flexDirection: "column", gap: 20, minWidth: 0 }}>
                  {decs.length > 0 && <section aria-label="Needs you" style={{ ...panel, overflow: "hidden" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 18px" }}><span className="om-pulse" style={{ width: 9, height: 9, borderRadius: 5, background: C.you }} /><b style={{ ...ttl }}>Needs you</b><span className="om-n" style={{ color: C.you, fontWeight: 700 }}>{waiting}</span><span style={{ fontSize: 12.5, color: C.faint }}>a line decision, the oldest first</span></div>
                    {decs.map(decRow)}
                  </section>}
                  <section aria-label="Cards" style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
                    <div className="kb-bar" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                      <b style={{ ...ttl, fontSize: 15 }}>Cards</b><span className="om-n" style={{ color: C.faint, fontSize: 13 }}>{loading ? "" : shownCards.length === cards.length ? cards.length : shownCards.length + " de " + cards.length}</span>
                      <span style={{ marginLeft: "auto" }} />
                      {view === "quadro" && <SegGroup label="Agrupar por" value={group} onChange={(g) => setGroup(g)} items={[{ k: "estado", label: "Por estado" }, { k: "tipo", label: "Por tipo" }]} />}
                      <SegGroup tabs label="Preview" value={view} onChange={(v) => setView(v)} items={[{ k: "quadro", icon: <Ico n="grid" s={16} />, aria: "Quadro" }, { k: "lista", icon: <Ico n="list" s={16} />, aria: "Lista" }]} />
                    </div>
                    <div className="kb-filters" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                      <SegGroup label="Dono dos cards" value={own} onChange={(k) => { setOwn(k); say(k === "meus" ? "Filter saved on this host: My cards" : "Filter saved on this host: All"); }} items={[{ k: "meus", label: "Meus cards", icon: <Ico n="user" s={13} />, count: nMine }, { k: "todos", label: "Todos", count: nAll }]} />
                      <FilterField inputRef={kbSearch} value={q} onValue={setQ} placeholder="Search or filter…" label="Buscar ou filtrar cards"
                        sections={[
                          { id: "kb-tipo", title: "Tipo", value: tf, onChange: (k) => setTf(k as "all" | PCard["type"]), options: [{ k: "all", label: "Todos" }, { k: "feature", label: "feature", icon: <Ico n={TYPE_IC.feature} s={13} /> }, { k: "bug", label: "bug", icon: <Ico n={TYPE_IC.bug} s={13} /> }, { k: "hotfix", label: "hotfix", icon: <Ico n={TYPE_IC.hotfix} s={13} /> }] },
                        ]}
                        tokens={[...(tf !== "all" ? [{ id: "tipo", label: "Tipo: " + tf, onRemove: () => setTf("all") }] : []), ...(who.length ? [{ id: "dono", label: peopleToken("Dono", who, KB_PEOPLE), onRemove: () => setWho([]) }] : [])]}
                        onClear={() => { setTf("all"); setWho([]); }}
                        people={{ id: "kb-dono", title: "Dono", people: KB_PEOPLE, selected: who, onChange: (ids) => { setWho(ids); if (own === "meus" && ids.some((x) => x !== "WL")) { setOwn("todos"); say("Filtro mudou para Todos: você escolheu cards de colegas"); } } }} />
                      
                      <div className="sg sg-acts" role="group" aria-label="Actions">
                        {view === "quadro" && <button type="button" className="sg-i sg-ico" aria-pressed={drag} disabled={group !== "estado"} title={group !== "estado" ? "Simulation is valid for frame by state" : "Simular arrasto"} aria-label="Simular arrasto" onClick={() => setDrag(!drag)} style={{ opacity: group !== "estado" ? 0.5 : 1 }}><Ico n="grip" s={15} /></button>}
                        <LegendButton items={LEGEND_KB} title="Legenda das cores" foot="Passe o mouse sobre a faixa de um card para ver o estado." />
                      </div>
                    </div>
                    <div className="kb-states" style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                      <SegGroup scroll label="Filter by Situation" value={sf} onChange={(k) => setSf(k)} items={[{ k: "all", label: "Todos", count: ownCards.length }, ...(["you", "bad", "agent", "ok", "idle"] as Kind[]).map((k) => ({ k, label: k === "agent" ? "Agentes" : k === "idle" ? "Parados" : KIND_NAME[k], count: sfCount(k), bar: KIND_C[k], ink: k === "idle" ? undefined : KIND_INK[k] }))]} />
                    </div>
                    {own === "meus" && !loading && !noMine && (colleagueBad.length > 0 || colleagueYou.length > 0) && (
                      <div role="status" className="kb-note" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 10px", minHeight: 32, padding: "4px 12px", borderRadius: 10, border: "1px solid " + C.line, background: "#ffffff05", fontSize: 12.5 }}>
                        <Ico n="users" s={14} c={C.faint} />
                        {colleagueBad.length > 0 && <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#fca5a5" }}><span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 4, background: "#f87171" }} />{colleagueBad.length} {colleagueBad.length === 1 ? "card de colega com erro" : "cards de colegas com erro"} na sprint</span>}
                        {colleagueBad.length > 0 && colleagueYou.length > 0 && <span aria-hidden="true" style={{ color: C.faint }}>·</span>}
                        {colleagueYou.length > 0 && <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: C.youInk }}><span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 4, background: C.you }} />{colleagueYou.length} {colleagueYou.length === 1 ? "card de colega precisa" : "cards de colegas precisam"} de você</span>}
                        <button type="button" onClick={() => { setOwn("todos"); say("Mostrando todos os cards"); }} style={{ border: 0, background: "none", padding: "0 2px", color: C.text2, fontSize: 12.5, fontWeight: 600, textDecoration: "underline", textUnderlineOffset: 3, cursor: "pointer" }}>Ver todos</button>
                      </div>
                    )}
                    {noMine ? <div className="kb-none" style={{ ...panel, minHeight: 260, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, padding: 28, textAlign: "center" }}>
                      <span style={{ width: 44, height: 44, borderRadius: 22, display: "grid", placeItems: "center", background: C.raised, border: "1px solid " + C.line, color: C.muted }}><Ico n="user" s={20} /></span>
                      <b style={{ ...ttl, fontSize: 16 }}>You have no cards on this sprint</b>
                      <span style={{ fontSize: 13, color: C.muted, maxWidth: 420 }}>Os {cards.length} cards da Sprint 1 foram criados por colegas. Veja todos para acompanhar a sprint.</span>
                      {(colleagueBad.length > 0 || colleagueYou.length > 0) && <span style={{ fontSize: 12.5, display: "inline-flex", flexWrap: "wrap", justifyContent: "center", gap: 8 }}>{colleagueBad.length > 0 && <span style={{ color: "#fca5a5" }}>{colleagueBad.length} com erro</span>}{colleagueYou.length > 0 && <span style={{ color: C.youInk }}>{colleagueYou.length} {colleagueYou.length === 1 ? "precisa" : "precisam"} de você</span>}</span>}
                      <button type="button" className="om-b" onClick={() => { setOwn("todos"); say("Mostrando todos os cards"); }} style={bs("transparent", C.text, { height: 36, border: "1px solid " + C.line2, marginTop: 4 })}>Ver todos</button>
                    </div>
                    : loading ? <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(150px, 1fr))", gap: 10 }}>{[0, 1, 2, 3, 4].map((i) => <div key={i} className="om-skel" style={{ height: 180 }} />)}</div>
                    : view === "quadro" ? <div className="kb-scroll"><div style={{ position: "relative", display: "grid", gridAutoFlow: "column", gridAutoColumns: "256px", gap: 12, width: "max-content", alignItems: "stretch" }}>
                      {bcols.map((col) => { const over = col.wip !== undefined && col.cs.length > col.wip; const drop = !!dragSrc && col.k === "agent"; return (
                        <section key={col.k} className="kb-col" aria-label={col.t} data-drop={drop ? "1" : "0"}>
                          <div className="kb-head">
                            <span style={{ width: 8, height: 8, borderRadius: 4, background: col.color, flex: "none" }} />
                            <span className="om-ell" style={{ ...ttl, fontSize: 12.5, minWidth: 0 }}>{col.t}</span>
                            <span className="om-n kb-count">{col.cs.length}</span>
                            {over && <span className="kb-wip" title={"Limite de " + col.wip + " cards em andamento estourado"}>WIP {col.cs.length}/{col.wip}</span>}
                          </div>
                          <div className="kb-body">
                            {drop && <div className="kb-ph"><span>Drop here · the agent starts the card</span></div>}
                            {col.cs.map((c) => kcard(c, !!dragSrc && dragSrc.id === c.id))}
                            {!col.cs.length && !drop && <div className="kb-empty"><span className="kb-empty-ic"><Ico n={col.ic} s={16} /></span><b style={{ fontSize: 12.5, color: C.text2 }}>{q || tf !== "all" || sf !== "all" ? "Nenhum card neste filtro" : col.empty}</b><span style={{ fontSize: 12, color: C.faint, maxWidth: 190 }}>{q || tf !== "all" || sf !== "all" ? "Ajuste a busca ou limpe os filtros." : col.hint}</span></div>}
                          </div>
                        </section>); })}
                      {dragSrc && dropIdx >= 0 && <div className="kb-ghost" aria-hidden="true" style={{ left: dropIdx * 268 + 40, top: 120 }}>{kcard(dragSrc)}</div>}
                    </div></div>
                    : <div className="pj-list" role="table" aria-label="Cards do projeto" style={{ ...panel, overflow: "hidden" }}>
                      <div className="pj-tr pj-th" role="row"><span role="columnheader">ID</span><span role="columnheader">Card</span><span role="columnheader">Fase</span><span role="columnheader">Situation</span><span role="columnheader" className="pj-num">Testes</span><span role="columnheader" className="pj-num">Custo</span><span role="columnheader" className="pj-num">Atualizado</span><span role="columnheader" className="pj-num">It's not going to go to the show</span></div>
                      {[...shownCards].sort((a, b) => COLS.findIndex((x) => x.k === a.col) - COLS.findIndex((x) => x.k === b.col)).map((c) => (
                        <div key={c.id} className="pj-tr pj-row" role="row" title={"Faixa: " + KIND_NAME[kind(c)]} style={{ boxShadow: stripOf(tone(c)) }}>
                          <span role="cell" style={{ display: "flex", alignItems: "center", gap: 6, fontFamily: mono, fontSize: 12.5, color: C.text2 }}>{c.id}<span className="kb-av" title={ownerLabel(c.owner)} aria-label={ownerLabel(c.owner)} style={{ fontFamily: "inherit" }}>{c.owner}</span></span>
                          <span role="cell" style={{ minWidth: 0, display: "flex", alignItems: "center", gap: 8 }}><TypeChip type={c.type} /><span className="om-ell" style={{ fontWeight: 600 }}>{c.title}</span></span>
                          <span role="cell" style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 5 }}><span className="om-ell" style={{ fontSize: 12.5, color: C.muted }}>{PHASES[c.phase]}</span><StepBar phase={c.phase} color={tone(c)} /></span>
                          <span role="cell" className="om-ell" style={{ fontSize: 12.5, color: toneInk(c) }}>{c.status}</span>
                          <span role="cell" className="pj-num om-n" style={{ color: c.tests && c.tests[0] === c.tests[1] ? C.okInk : C.muted }}>{c.tests ? c.tests[0] + "/" + c.tests[1] : "–"}</span>
                          <span role="cell" className="pj-num om-n">{usd(c.cost)}</span>
                          <span role="cell" className="pj-num om-n" style={{ color: C.faint }}>{c.when}</span>
                          <span role="cell" className="pj-num"><button type="button" className="om-b pj-act" onClick={() => say("Abre o card " + c.id)} style={kind(c) === "you" ? bs(C.you, "#1a1206", { height: 32 }) : bs("transparent", C.text, { height: 32, border: "1px solid " + C.line2 })}>{kind(c) === "you" ? "Decidir" : kind(c) === "bad" ? "Ver o erro" : c.col === "agent" ? <><span className="om-live-dot om-pulse" />Ao vivo</> : "Abrir"}</button></span>
                        </div>))}
                    </div>}
                  </section>
                </div>
                <div className="om-side"><aside aria-label="Painel lateral">
                  <section className="om-grow" style={{ ...panel, padding: 16 }}>
                    <b style={{ ...ttl, marginBottom: 8 }}>Agora</b>
                    <div className="om-scroll" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      {loading ? <div className="om-skel" style={{ height: 60 }} /> : live.length ? live.map((c) => <div key={c.id} style={{ display: "flex", gap: 9 }}><span className="om-pulse" style={{ width: 8, height: 8, borderRadius: 4, background: C.agent, marginTop: 6, flex: "none" }} /><div style={{ minWidth: 0, fontSize: 13 }}><span style={{ fontFamily: mono, color: C.agentInk }}>{c.id}</span> {c.status}<div style={{ fontSize: 12, color: C.faint }}>running for {c.when}</div></div></div>)
                        : <div style={{ fontSize: 13, color: C.muted }}>At agents runningfonte. When a cardfontes, the most recent action appears here.</div>}
                    </div>
                  </section>
                  <section className="om-fixed" style={{ ...panel, padding: 16 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}><b style={{ ...ttl }}>Sprint 1</b><span className="om-n" style={{ fontSize: 12, color: C.faint }}>30/11 a 14/12</span></div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: C.muted, margin: "8px 0 6px" }}><span>dia 13 de 15</span><span className="om-n">{shipped} de {cards.length} entregues</span></div>
                    <div style={{ height: 6, borderRadius: 3, background: C.raised }}><div style={{ width: (13 / 15) * 100 + "%", height: "100%", borderRadius: 3, background: "#8a93b8" }} /></div>
                    <button type="button" onClick={() => say("Abre /p/orch-demo-75593e/sprints/1")} className="pj-link">Ver a sprint<Ico n="arrow" s={13} /></button>
                  </section>
                  <section className="om-grow" style={{ ...panel, padding: 16 }}>
                    <b style={{ ...ttl, marginBottom: 8 }}>Atividade recente</b>
                    <div className="om-scroll" style={{ display: "flex", flexDirection: "column", gap: 9, fontSize: 12.5 }}>
                      {[["33", "code review completed, 14 of 14 tests", "1 hour ago", C.ok], ["32", "bug aberto por Ana (S3)", "2 days ago", "#8a93b8"], ["34", "hotfix aberto (S1)", "2 days ago", "#8a93b8"], ["35", "rascunho criado", "2 days ago", "#8a93b8"]].map(([id, t, w, col]) => <div key={id + t} style={{ display: "grid", gridTemplateColumns: "8px minmax(0,1fr) auto", alignItems: "center", columnGap: 8 }}><span style={{ width: 6, height: 6, borderRadius: 3, background: col }} /><span className="om-ell"><span style={{ fontFamily: mono, color: C.text2 }}>{id}</span> · {t}</span><span style={{ color: C.faint }}>{w}</span></div>)}
                    </div>
                  </section>
                </aside></div>
              </div></div>
            </>}
          </div>
        </div>
        <footer style={{ display: "flex", alignItems: "center", flexWrap: "wrap", padding: "8px 20px", borderTop: "1px solid " + C.line, fontSize: 12.5, color: C.muted, background: C.rail }}>
          <b style={{ color: C.text2, fontWeight: 600 }}>orch-demo</b>{sep}<span><span className={agents ? "om-pulse" : ""} style={{ display: "inline-block", width: 7, height: 7, borderRadius: 4, background: C.agent, marginRight: 6 }} />{agents ? agents + (agents === 1 ? " agente trabalhando" : " agentes trabalhando") : "No agents running"}</span>{sep}<span><span style={{ display: "inline-block", width: 7, height: 7, borderRadius: 4, background: C.you, marginRight: 6 }} /><span style={{ color: C.youInk }}>{waiting}</span> {waiting === 1 ? "decision awaits you" : "decisions await you"}</span>
          <span style={{ marginLeft: "auto", fontFamily: mono, color: C.faint }}>orch 2.12.0</span>
        </footer>
        <Toast text={toast} />
      </div>
    </div>
  );
}
const KB_CSS = ".om .kb-scroll{overflow-x:auto;scroll-behavior:smooth;scroll-snap-type:x proximity;padding:2px 2px 12px;margin:0 -2px;scrollbar-width:thin;scrollbar-color:#3a4570 transparent}.om .kb-scroll::-webkit-scrollbar{height:8px}.om .kb-scroll::-webkit-scrollbar-thumb{background:#3a4570;border-radius:4px}.om .kb-col{scroll-snap-align:start;scrollbar-gutter:stable;display:flex;flex-direction:column;box-sizing:border-box;width:256px;min-height:390px;max-height:580px;overflow-y:auto;border-radius:14px;border:1px solid #2e3860;background:#ffffff07;scrollbar-width:thin;scrollbar-color:#3a4570 transparent;transition:border-color .15s,background .15s,box-shadow .15s}.om .kb-col[data-drop='1']{border:1.5px dashed #8b7bff;background:#8b7bff12;box-shadow:0 0 0 4px #8b7bff1a}.om .kb-head{position:sticky;top:0;z-index:3;display:flex;align-items:center;gap:8px;height:46px;flex:none;padding:0 12px;background:#0b1020;border-bottom:1px solid #2e3860}.om .kb-count{min-width:22px;height:20px;padding:0 7px;border-radius:10px;background:#1c2444;border:1px solid #3a4570;color:#e3e7f3;font-size:11.5px;font-weight:650;display:inline-flex;align-items:center;justify-content:center;flex:none}.om .kb-wip{margin-left:auto;display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 7px;border-radius:10px;border:1px solid #f5a52455;background:#f5a5241a;color:#f5c46a;font-size:11px;font-weight:650;white-space:nowrap;flex:none}.om .kb-body{display:flex;flex-direction:column;gap:8px;padding:8px;flex:1}.om .kb-card{position:relative;box-sizing:border-box;width:100%;height:160px;flex:none;overflow:hidden;display:flex;flex-direction:column;gap:8px;padding:12px 12px 10px 15px;border-radius:12px;border:1px solid #2e3860;background:#151c36;cursor:pointer;text-align:left;box-shadow:inset 3px 0 0 var(--st);transition:transform .15s ease,box-shadow .15s ease,border-color .15s ease}.om .kb-card:hover{transform:translateY(-2px);border-color:#4a5688;box-shadow:inset 3px 0 0 var(--st),0 14px 28px -14px #000}.om .kb-card:focus-visible{outline:2px solid #a3a9c2;outline-offset:2px}.om .kb-ttl{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;height:36px;flex:none;line-height:18px;font-size:13.5px;font-weight:650;color:#f7f8fc}.om .kb-need{display:inline-flex;align-items:center;gap:4px;height:18px;padding:0 7px 0 5px;border-radius:9px;border:1px solid #f5a52455;background:#f5a5241a;color:#f5c46a;font-size:11px;font-weight:650;white-space:nowrap;flex:none}.om .kb-bad{border-color:#f8717155;background:#f871711a;color:#fca5a5}.om .kb-ag{width:22px;height:22px;border-radius:11px;display:inline-grid;place-items:center;border:1px solid #60a5fa66;background:#60a5fa1a;color:#93c5fd;flex:none}.om .kb-av{box-sizing:border-box;width:22px;height:22px;border-radius:11px;display:inline-grid;place-items:center;border:1.5px solid #ffffff;background:transparent;color:#c4b5fd;font-size:9px;font-weight:600;letter-spacing:.02em;flex:none}.om .kb-own button:focus-visible{outline:2px solid #a3a9c2;outline-offset:1px}.om .kb-own-n{min-width:20px;height:18px;padding:0 6px;border-radius:9px;background:#1c2444;border:1px solid #3a4570;color:#e3e7f3;font-size:11px;font-weight:650;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box}.om .kb-src{opacity:.4;border-style:dashed}.om .kb-ph{box-sizing:border-box;height:160px;flex:none;border:1.5px dashed #8b7bff;border-radius:12px;background:#8b7bff0f;display:flex;justify-content:center;align-items:flex-start;text-align:center;padding:16px 24px 0;color:#c5cbe0;font-size:12.5px}.om .kb-ghost{position:absolute;z-index:6;width:236px;pointer-events:none;transform:rotate(3deg)}.om .kb-ghost .kb-card{border-color:#8b7bff;box-shadow:inset 3px 0 0 var(--st),0 26px 44px -12px #000;background:#1a2240}.om .kb-empty{box-sizing:border-box;height:160px;flex:none;border:1px dashed #3a4570;border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-align:center;padding:0 16px}.om .kb-empty-ic{width:34px;height:34px;border-radius:17px;display:grid;place-items:center;background:#1c2444;border:1px solid #2e3860;color:#c5cbe0}@media (prefers-reduced-motion:reduce){.om .kb-card,.om .kb-col{transition:none}.om .kb-scroll{scroll-behavior:auto}.om .kb-card:hover{transform:none}}";
const PJ_CSS = ".om .pj-switch{display:inline-flex;align-items:center;gap:8px;height:34px;padding:0 10px 0 6px;border-radius:10px;border:1px solid transparent;background:transparent;color:#f7f8fc;font-weight:600;font-size:13.5px;cursor:pointer}.om .pj-switch:hover{background:#ffffff0d;border-color:#2e3860}.om .pj-badge{width:24px;height:24px;border-radius:7px;display:grid;place-items:center;font-size:10.5px;font-weight:700;color:#fff;background:linear-gradient(135deg,#6d5dfc,#5b4bd6)}.om .pj-tab{display:inline-flex;align-items:center;gap:7px;height:32px;padding:0 10px;border-radius:9px;font-size:13px;color:#c5cbe0;cursor:pointer;white-space:nowrap}.om .pj-tab:hover{background:#ffffff0d;color:#f7f8fc}.om .pj-tab-on{background:#1c2444;color:#f7f8fc;font-weight:600}.om .pj-search{display:flex;align-items:center;gap:8px;width:180px;height:34px;padding:0 10px;border-radius:10px;border:1px solid #3a4570;background:#0b1020;color:#b4bcd6;font-size:13px;cursor:pointer}.om .pj-doctor{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 12px;border-radius:17px;border:1px solid #2e3860;background:transparent;color:#e3e7f3;font-size:12.5px;font-weight:550;cursor:pointer}.om .pj-doctor:hover{background:#ffffff0d}.om .pj-type{font-size:10.5px;font-weight:600;letter-spacing:.02em;padding:1px 6px;border-radius:6px;border:1px solid #3a4570;color:#c5cbe0;flex:none}.om .pj-tile:focus-visible{outline:2px solid #a3a9c2;outline-offset:2px}.om .pj-dec-top{grid-template-columns:52px minmax(0,1.5fr) 120px minmax(0,1.3fr) 72px 24px!important}.om .pj-list{container-type:inline-size}.om .pj-tr{display:grid;grid-template-columns:64px minmax(0,2.3fr) minmax(120px,1.1fr) minmax(0,1.3fr) 52px 72px 76px 108px;column-gap:12px;align-items:center;padding:0 14px 0 16px}.om .pj-th{height:40px;font-size:11.5px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#b4bcd6;border-bottom:1px solid #2e3860;white-space:nowrap}.om .pj-row{min-height:60px;border-bottom:1px solid #2e3860;cursor:pointer}.om .pj-row:last-child{border-bottom:0}.om .pj-row:hover{background:#ffffff08}.om .pj-num{text-align:right;justify-self:end;white-space:nowrap}.om .pj-act{min-width:96px;justify-content:center}.om .pj-link{margin-top:10px;display:inline-flex;align-items:center;gap:4px;border:0;background:none;padding:0;color:#e3e7f3;text-decoration:underline;text-underline-offset:3px;font-size:12.5px;font-weight:600;cursor:pointer}@container (max-width:760px){.om .pj-tr{grid-template-columns:64px minmax(0,2fr) minmax(0,1.4fr) 76px 112px}.om .pj-tr>:nth-child(3),.om .pj-tr>:nth-child(5),.om .pj-tr>:nth-child(7){display:none}}";
type Scn = "decisoes" | "agentes" | "emdia" | "erro" | "vazio" | "carregando" | "update";
type UpdPhase = "latest" | "idle" | "down" | "kit" | "restart" | "done";
type SK = "you" | "bad" | "agent" | "start" | "nosprint" | "ok";
type Filter = "all" | "you" | "bad" | "agent" | "ok" | "idle";
interface Proj { id: string; name: string; badge: string; hue: [string, string]; stack: string; sprint: { day: number; total: number } | null; path: string; git: boolean; init: boolean; open: number; waiting: number; agents: number; openByDay: number[]; costByDay: number[]; cost: number; costBefore: number; people: string[]; err?: string }
interface Decision { id: string; pid: string; title: string; type: "feature" | "bug" | "hotfix"; phase: string; ask: string; age: string; detail: string }
const SM: Record<SK, { color: string; rank: number }> = { you: { color: C.you, rank: 0 }, bad: { color: C.bad, rank: 1 }, agent: { color: C.agent, rank: 2 }, start: { color: C.lilac, rank: 3 }, nosprint: { color: C.faint, rank: 4 }, ok: { color: C.ok, rank: 5 } };
// Card rating = the lateral range: amber waits for you, red error, blue spinning agent, green in day, neutral stopped or without activity.
const NEUTRAL = "#8a93b8";
const STRIP: Record<SK, string> = { you: C.you, bad: C.bad, agent: C.agent, ok: C.ok, start: NEUTRAL, nosprint: NEUTRAL };
const LEGEND_HOME: LegendItem[] = [
  { c: C.you, ink: C.youInk, t: "Espera você", d: "There's a decision pending. The project needs you to follow." },
  { c: C.bad, ink: "#fca5a5", t: "With errors", d: "An agent stopped making a mistake and nobody took it back." },
  { c: C.agent, ink: C.agentInk, t: "Agente rodando", d: "There are agents working, and nothing awaits you\u00f4nia" },
  { c: C.ok, ink: C.okInk, t: "Em dia", d: "Projeto pronto, com sprint e sem pendência." },
  { c: NEUTRAL, ink: C.muted, t: "Parado ou sem atividade", d: "Para iniciar, ou sem sprint hoje." },
];
const STATE_NAME: Record<SK, string> = { you: "Espera você", bad: "With errors", agent: "Agente rodando", ok: "Em dia", start: "Parado ou sem atividade", nosprint: "Parado ou sem atividade" };
const PREP = ["Rodar git init", "Criar .orch/, agentes e skills", "Read code stack", "Resolver o que o doctor resolve sozinho"];
const DECISIONS: Decision[] = [
  { id: "OD-12", pid: "orch-demo", title: "Export of CSV reports", type: "feature", phase: "Development plan", ask: "Aprovar o plano (7 tarefas)", age: "12 minutes ago", detail: "The agent proposes seven tasks in three files. All doubts have been answered." },
  { id: "OD-09", pid: "orch-demo", title: "Timeout no upload de arquivos grandes", type: "bug", phase: "Verdict", ask: "Decidir 1 achado aberto", age: "1 hour ago", detail: "Tests passing (14 of 14). The reviewer left 1 finding of mean severity over retry." },
];
const LIVE = [
  { pid: "orch-demo", card: "OD-12", text: "Implementando tarefa 3 de 7 · editando export/csv.py" },
  { pid: "orch-demo", card: "OD-14", text: "Gerando o plano de testes" },
  { pid: "calculator", card: "CA-03", text: "Rodando testes · 18 de 40" },
];
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
function makeProjects(scn: Scn, phoneReady: boolean): Proj[] {
  if (scn === "vazio" || scn === "carregando") return [];
  const od: Proj = { id: "orch-demo", name: "orch-demo", badge: "OD", hue: ["#6d5dfc", "#5b4bd6"], stack: "Python · JavaScript", sprint: { day: 4, total: 10 }, path: "~/MoonSpace/projects/orch-demo", git: true, init: true, open: 5, waiting: scn === "decisoes" ? 2 : 0, agents: scn === "agentes" ? 2 : 0, err: scn === "erro" ? "Agente parou no OD-14 · 3 testes falharam" : undefined, openByDay: [2, 3, 3, 4, 4, 5, 5], costByDay: [0, 0, 0.02, 0, 0.05, 0.01, 0.05], cost: 0.13, costBefore: 0.1, people: ["WL", "AD"] };
  const ph: Proj = { id: "phone", name: "phone", badge: "P", hue: ["#3b6fe0", "#1d4ed8"], stack: "", sprint: scn === "emdia" ? { day: 1, total: 10 } : null, path: "~/MoonSpace/projects/phone", git: phoneReady, init: phoneReady, open: 0, waiting: 0, agents: 0, openByDay: [0, 0, 0, 0, 0, 0, 0], costByDay: [0, 0, 0, 0, 0, 0, 0], cost: 0, costBefore: 0, people: ["WL"] };
  const ca: Proj = { id: "calculator", name: "calculator", badge: "C", hue: ["#15803d", "#166534"], stack: "Java", sprint: { day: 2, total: 10 }, path: "~/MoonSpace/projects/calculator", git: true, init: true, open: 1, waiting: scn === "erro" ? 1 : 0, agents: scn === "agentes" ? 1 : 0, openByDay: [0, 0, 0, 0, 1, 1, 1], costByDay: [0, 0, 0, 0, 0, 0, 0], cost: 0, costBefore: 0, people: ["WL"] };
  return [od, ph, ca];
}
const stateOf = (p: Proj): SK => (!p.git || !p.init ? "start" : p.err ? "bad" : p.waiting ? "you" : p.agents ? "agent" : !p.sprint ? "nosprint" : "ok");
const chipText = (p: Proj, k: SK) => k === "bad" ? (p.err || "Erro") : k === "you" ? p.waiting + (p.waiting === 1 ? "decision awaits you" : "decisions await you") : k === "agent" ? p.agents + (p.agents === 1 ? " agente trabalhando" : " agentes trabalhando") : k === "start" ? (p.git ? "Para iniciar" : "Para iniciar · sem git") : k === "nosprint" ? "Sem sprint hoje" : "Em dia";
const actText = (p: Proj, k: SK) => k === "bad" ? "Ver o erro" : k === "you" ? "Revisar " + p.waiting + (p.waiting === 1 ? "decision" : "decisions") : k === "agent" ? "Acompanhar ao vivo" : k === "start" ? "Preparar projeto" : k === "nosprint" ? "Criar sprint" : "Abrir projeto";
const HOME_CSS = ".om .om-stp-wrap{container-type:inline-size}.om .om-stp{list-style:none;margin:0;padding:0;width:100%;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;align-items:stretch}.om .om-stp-i{display:flex;flex-direction:column;align-items:stretch;gap:12px;min-width:0;animation:om-stp-in .32s ease-out both}@keyframes om-stp-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}.om .om-stp-head{position:relative;display:flex;justify-content:center;height:44px;align-items:center}.om .om-stp-node{position:relative;z-index:1;width:44px;height:44px;border-radius:22px;display:grid;place-items:center;background:#0b1020;border:1.5px solid #3a4570;color:#b4bcd6;transition:border-color .2s,box-shadow .2s,background .2s,color .2s}.om .om-stp-i[data-state=now] .om-stp-node{border:2px solid #8b7bff;color:#f7f8fc;background:#1c1a4a;box-shadow:0 0 0 5px #8b7bff26,0 0 22px #8b7bff66}.om .om-stp-i[data-state=done] .om-stp-node{border-color:#4ade80;background:#4ade801a;color:#86efac}.om .om-stp-line{position:absolute;top:21px;left:calc(50% + 30px);width:calc(100% + 16px - 60px);height:2px;border-radius:1px;background:#2e3860;overflow:hidden}.om .om-stp-line>span{display:block;height:100%;background:linear-gradient(90deg,#4ade80,#8b7bff);transition:width .45s ease}.om .om-stp-card{flex:1;display:flex;flex-direction:column;gap:6px;padding:14px;border-radius:14px;border:1px solid #2e3860;background:#1a2240;text-align:left;min-height:178px;transition:border-color .15s,transform .15s,background .15s}.om .om-stp-card:hover{border-color:#4a5688;transform:translateY(-1px)}.om .om-stp-i[data-state=now] .om-stp-card{border-color:#8b7bff80;background:linear-gradient(180deg,#8b7bff14,transparent 60%),#1a2240;box-shadow:0 10px 30px -14px #8b7bff80}.om .om-stp-i[data-state=next] .om-stp-card{opacity:.62}.om .om-stp-i[data-state=next] .om-stp-card:hover{opacity:.85}.om .om-stp-act{margin-top:auto;padding-top:8px;min-height:42px;display:flex;align-items:flex-end}.om .om-stp-sim{height:26px;padding:0 10px;border-radius:13px;border:1px solid #2e3860;background:transparent;color:#c5cbe0;font-size:12px;cursor:pointer}.om .om-stp-sim[data-on='1']{border-color:#8b7bff;color:#f7f8fc;background:#8b7bff1f}.om .om-stp-sim:focus-visible{outline:2px solid #c5cbe0;outline-offset:2px}@container (max-width:640px){.om .om-stp{grid-template-columns:minmax(0,1fr);gap:12px}.om .om-stp-i{flex-direction:row;gap:14px}.om .om-stp-head{height:auto;align-items:flex-start;flex:none}.om .om-stp-line{top:50px;left:21px;width:2px;height:calc(100% + 12px - 50px)}.om .om-stp-line>span{width:100%!important;height:var(--fill,0%)}.om .om-stp-card{min-height:0}}@media (prefers-reduced-motion:reduce){.om .om-stp-i{animation:none}.om .om-stp-line>span,.om .om-stp-node,.om .om-stp-card{transition:none}}.om-filters{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-start;gap:8px}";
function Spark({ values, color, h = 28 }: { values: number[]; color: string; h?: number }) {
  const lo = Math.min(...values), hi = Math.max(...values), r = hi - lo || 1, flat = hi === lo;
  const d = values.map((v, i) => (i ? "L" : "M") + ((i * 100) / (values.length - 1)).toFixed(1) + "," + (flat ? h - 4 : h - 4 - ((v - lo) * (h - 8)) / r).toFixed(1)).join(" ");
  return <svg viewBox={"0 0 100 " + h} width="100%" height={h} preserveAspectRatio="none" aria-hidden="true" style={{ display: "block" }}><path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" opacity={flat ? 0.5 : 1} /></svg>;
}
function UpdateCenter({ phase, setPhase, kit, setKit, onClose, say, mono }: { phase: "latest" | "idle" | "down" | "kit" | "restart" | "done"; setPhase: (p: "latest" | "idle" | "down" | "kit" | "restart" | "done") => void; kit: boolean; setKit: (v: boolean) => void; onClose: () => void; say: (m: string) => void; mono: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [pct, setPct] = useState(0);
  const busy = phase === "down" || phase === "kit" || phase === "restart";
  useEffect(() => { const el = box.current?.querySelector<HTMLElement>("[data-first]"); const opt: FocusOptions & { focusVisible?: boolean } = { focusVisible: false }; (el ?? box.current)?.focus(opt); }, [phase === "idle", phase === "done", phase === "latest"]);
  useEffect(() => {
    if (!busy) { if (phase === "idle") setPct(0); return undefined; }
    if (pct >= 100) { const t = setTimeout(() => setPhase("done"), 280); return () => clearTimeout(t); }
    const t = setTimeout(() => {
      const n = Math.min(100, pct + (pct < 55 ? 5 : pct < 85 ? 3 : 4));
      setPct(n);
      if (n >= 55 && phase === "down") setPhase("kit");
      if (n >= 85 && phase === "kit") setPhase("restart");
    }, 90);
    return () => clearTimeout(t);
  }, [phase, pct, busy]);
  const steps: { k: "down" | "kit" | "restart"; t: string; d: string }[] = [
    { k: "down", t: "Baixando", d: "pacote orch 2.13.0" },
    { k: "kit", t: "Instalando", d: kit ? "CLI, studio e os arquivos do Orch Studio dos 3 projetos" : "CLI e studio" },
    { k: "restart", t: "Reiniciando", d: "o studio volta sozinho nesta aba" },
  ];
  const order = ["down", "kit", "restart", "done"];
  const stepState = (k: string) => order.indexOf(phase) > order.indexOf(k) ? "ok" : phase === k ? "now" : "next";
  const news: { tag: "Novo" | "Melhoria" | "Correction"; ic: string; t: string }[] = [
    { tag: "Novo", ic: "sparkle", t: "Decision queue of all projects at home" },
    { tag: "Novo", ic: "pulse", t: "Last live agent action on project card" },
    { tag: "Melhoria", ic: "bolt", t: "Doctor only checks what's changed since ci\u00eancia" },
    { tag: "Correction", ic: "wrench", t: "Cost of AI no longer disappear when switching sprints" },
  ];
  const trap = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") { e.stopPropagation(); onClose(); return; }
    if (e.key !== "Tab" || !box.current) return;
    const f = Array.from(box.current.querySelectorAll<HTMLElement>("button:not([disabled]),a[href]"));
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  const pill = (v: string, on: boolean, old?: boolean) => <span style={{ fontFamily: mono, fontSize: 12, padding: "2px 8px", borderRadius: 999, border: "1px solid " + (on ? "#8b7bff80" : C.line2), background: on ? "#8b7bff24" : "#ffffff08", color: on ? "#e4dfff" : C.muted, fontWeight: on ? 600 : 500, textDecoration: old ? "line-through" : "none" }}>{v}</span>;
  const title = phase === "latest" ? "You are in the latest version" : phase === "done" ? "Atualizado para a 2.13.0" : busy ? "Atualizando o orch" : "New version available";
  return (
    <div ref={box} role="dialog" aria-modal="false" aria-labelledby="om-upd-title" tabIndex={-1} className="om-upd-pop om-up2"
         onClick={(e) => e.stopPropagation()} onKeyDown={trap}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
        <span className="om-up2-badge" aria-hidden="true"><Ico n={phase === "done" ? "check" : phase === "latest" ? "check" : "update"} s={20} c="#fff" /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div id="om-upd-title" style={{ fontWeight: 650, fontSize: 15, color: C.text, lineHeight: 1.3 }}>{title}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
            {phase === "latest" ? pill("2.12.0", true) : <>{pill("2.12.0", false, phase === "done")}<Ico n="chev" s={13} c={C.faint} />{pill("2.13.0", true)}</>}
            <span style={{ fontSize: 12, color: C.faint, marginLeft: 2 }}>{phase === "latest" ? "checked 5 min" : phase === "idle" ? "published 2 days ago" : ""}</span>
          </div>
        </div>
        <button type="button" className="om-ib om-up2-x" aria-label="Fechar" onClick={onClose}><Ico n="x" s={16} /></button>
      </div>
      {phase === "idle" && <>
        <div style={{ borderTop: "1px solid #2e386099", paddingTop: 12 }}>
          <div style={{ fontSize: 11.5, fontWeight: 600, letterSpacing: ".04em", textTransform: "uppercase", color: C.faint, marginBottom: 8 }}>Destaques da 2.13.0</div>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
            {news.map((n) => <li key={n.t} style={{ display: "grid", gridTemplateColumns: "22px 74px minmax(0,1fr)", alignItems: "center", columnGap: 8 }}>
              <span style={{ width: 22, height: 22, borderRadius: 7, display: "grid", placeItems: "center", background: "#8b7bff1a", color: C.lilac }}><Ico n={n.ic} s={13} /></span>
              <span style={{ justifySelf: "start", fontSize: 11, fontWeight: 600, padding: "1px 7px", borderRadius: 999, border: "1px solid " + C.line2, color: C.text2 }}>{n.tag}</span>
              <span style={{ fontSize: 12.5, color: C.text2, lineHeight: 1.35 }}>{n.t}</span>
            </li>)}
          </ul>
          <button type="button" className="om-up2-link" onClick={() => say("Abre o CHANGELOG completo da 2.13.0")}>Ver changelog completo<Ico n="arrow" s={13} /></button>
        </div>
        <button type="button" role="checkbox" aria-checked={kit} className="om-up2-check" onClick={() => setKit(!kit)}>
          <span aria-hidden="true" style={{ width: 16, height: 16, borderRadius: 5, flex: "none", display: "grid", placeItems: "center", background: kit ? C.violet : "transparent", border: "1.5px solid " + (kit ? C.violet : C.line2), color: "#fff" }}>{kit && <Ico n="check" s={11} c="#fff" />}</span>
          <span style={{ fontSize: 12.5, color: C.text2 }}>Also update Orch Studio files</span>
        </button>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" data-first className="om-b om-up2-primary" onClick={() => { setPct(0); setPhase("down"); }}>Atualizar agora</button>
          <button type="button" className="om-up2-ghost" onClick={onClose}>Mais tarde</button>
        </div>
      </>}
      {busy && <div aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: 12, borderTop: "1px solid #2e386099", paddingTop: 12 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", fontSize: 12.5 }}>
          <span style={{ color: C.text2 }}>{steps.find((s) => s.k === phase)?.t}…</span>
          <span className="om-n" style={{ fontFamily: mono, color: C.text, fontWeight: 600 }}>{pct}%</span>
        </div>
        <div role="progressbar" aria-label="Update Progress" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="om-up2-track"><div className="om-up2-fill" style={{ width: pct + "%" }} /></div>
        <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          {steps.map((s) => { const st = stepState(s.k); return <li key={s.k} style={{ display: "grid", gridTemplateColumns: "18px minmax(0,1fr)", columnGap: 10, alignItems: "center", fontSize: 13, color: st === "next" ? C.faint : C.text }}>
            <span aria-hidden="true" style={{ width: 18, height: 18, borderRadius: 9, display: "grid", placeItems: "center", background: st === "ok" ? "#4ade8022" : "transparent", border: "1.5px solid " + (st === "ok" ? C.ok : st === "now" ? C.violet : C.line2) }}>{st === "ok" ? <Ico n="check" s={11} c={C.okInk} /> : st === "now" ? <span className="om-pulse" style={{ width: 6, height: 6, borderRadius: 3, background: C.violet }} /> : null}</span>
            <span><b style={{ fontWeight: 600 }}>{s.t}</b><span style={{ color: C.faint }}> · {s.d}</span></span>
          </li>; })}
        </ol>
        <div style={{ fontSize: 12, color: C.faint }}>Agents running terminam antes do studio reiniciar.</div>
      </div>}
      {phase === "done" && <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: "6px 0 2px", textAlign: "center" }}>
        <svg width={52} height={52} viewBox="0 0 52 52" aria-hidden="true"><circle className="om-up2-ring" cx="26" cy="26" r="23" fill="#4ade8014" stroke={C.ok} strokeWidth={2} pathLength={1} /><path className="om-up2-tick" d="M16 27l7 7 13-15" fill="none" stroke={C.okInk} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" pathLength={1} /></svg>
        <div style={{ fontSize: 13, color: C.text2 }}>The studio restarted with the new version{kit ? ", and Orch Studio files on all 3 projects were updated" : ""}.</div>
        <div style={{ display: "flex", gap: 8, width: "100%", marginTop: 4 }}>
          <button type="button" data-first className="om-up2-ghost" style={{ flex: 1 }} onClick={() => say("Abre as novidades da 2.13.0")}>Ver novidades</button>
          <button type="button" className="om-up2-ghost" style={{ flex: 1 }} onClick={onClose}>Fechar</button>
        </div>
      </div>}
      {phase === "latest" && <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center", paddingTop: 4 }}>
        <svg width={120} height={64} viewBox="0 0 120 64" aria-hidden="true">
          <ellipse cx="60" cy="34" rx="54" ry="20" fill="none" stroke="#8b7bff33" strokeDasharray="3 5" />
          <circle cx="60" cy="32" r="20" fill="#8b7bff1f" stroke="#8b7bff66" />
          <path d="M51 32l6 6 12-13" fill="none" stroke={C.lilac} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="10" cy="30" r="2.5" fill={C.you} /><circle cx="108" cy="40" r="2.5" fill={C.agent} /><circle cx="86" cy="14" r="2" fill={C.ok} />
        </svg>
        <div style={{ fontSize: 12.5, color: C.muted, maxWidth: 280 }}>O studio verifica sozinho duas vezes por dia. Avisamos aqui e na barra de status quando sair outra.</div>
        <div style={{ display: "flex", gap: 8, width: "100%" }}>
          <button type="button" data-first className="om-up2-ghost" style={{ flex: 1 }} onClick={() => say("Checking updates...")}><Ico n="refresh" s={14} />Check again</button>
          <button type="button" className="om-up2-ghost" style={{ flex: 1 }} onClick={() => say("Abre o CHANGELOG da 2.12.0")}>Changelog</button>
        </div>
      </div>}
    </div>
  );
}
const STP: { t: string; d: string; ic: string; cta: string; done: string; next: string; say: string }[] = [
  { t: "Abrir um projeto", d: "Choose the folder of a git repository on this machine.", ic: "folder", cta: "Abrir pasta", done: "orch-demo aberto", next: "abrir a pasta", say: "Opens the Open Project col\u00e1geno dialog" },
  { t: "Prepare project", d: "The .orch creates the .orch, turns on the Claude Code and reads the code.", ic: "sparkle", cta: "Preparar projeto", done: "contexto lido", next: "o orch prepara em um clique", say: "Run the preparation: git, .orch/, agents and skill init" },
  { t: "Create the first card", d: "Descreva a feature ou o bug; o agente refina com você.", ic: "plus", cta: "Novo card", done: "card 31 criado", next: "descrever a primeira feature", say: "Opens the New Card dialog colar" },
  { t: "Decidir e entregar", d: "Você aprova cada etapa; o agente implementa, testa e revisa.", ic: "bolt", cta: "Abrir o quadro", done: "It was a first decision in the first decision in the first decision in the first decision in the first decision in the first decision in the first decision in the first trip in the first trip in the first trip in the first trip in the first trip in the first trip in trip in in the trip trip trip trip trip trip trip trip trip trip in trip trip trip trip trip trip trip trip in trip trip trip trip trip trip trip in Pru trip trip trip trip trip in trip trip trip trip trip trip trip trip trip trip trip trip trip trip trip in apropriada trip trip trip trip trip trip trip in in in in in trip trip trip trip trip trip trip trip trip trip trip trip trip trip trip trip trip trip trip trip in trip trip trip trip trip trip trip trip trip trip trip trip trip trip trip trip trip trip trip in in in in in in in in in in in in in in in in in in in in in in in in trip trip trip trip trip trip trip trip trip trip trip trip in in in in in was in in in in in in in in in in in trip diz\u00ea in in in in in in in in in in trip in in in in in in in in in in in in trip trip trip in in trip trip trip trip trip trip in trip trip trip trip", next: "aprovar as etapas no quadro", say: "Abre /p/orch-demo-75593e" },
];
const H_PEOPLE: Person[] = [{ id: "WL", name: "Wellintton Lisboa", me: true }, { id: "AD", name: "Andre Duarte", ex: true }, { id: "CM", name: "Camila Moraes", ex: true }, { id: "BC", name: "Bruno Castro", ex: true }, { id: "DS", name: "Daniel Souza", ex: true }, { id: "EL", name: "Eduarda Lima", ex: true }, { id: "FR", name: "Felipe Rocha", ex: true }, { id: "GN", name: "Gabriela Nunes", ex: true }, { id: "HA", name: "Henrique Alves", ex: true }, { id: "IM", name: "Isabela Martins", ex: true }, { id: "JR", name: "Joao Pedro Reis", ex: true }, { id: "LC", name: "Larissa Cardoso", ex: true }, { id: "MD", name: "Marcos Vinicius Dias", ex: true }, { id: "NF", name: "Natalia Freitas", ex: true }, { id: "OB", name: "Otavio Barros", ex: true }, { id: "PG", name: "Patricia Gomes", ex: true } ];
function Mockup() {
  const theme = useGrokTheme();
  const [scn, setScn] = useState<Scn>("decisoes");
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<"grade" | "lista">("grade");
  const [order, setOrder] = useState<"prioridade" | "recentes" | "nome">("prioridade");
  const [dev, setDev] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [prep, setPrep] = useState(-1);
  const [palette, setPalette] = useState(false);
  const [pq, setPq] = useState("");
  const [pi, setPi] = useState(0);
  const [toast, setToast] = useState("");
  const [openDec, setOpenDec] = useState<string | null>("OD-09");
  const [menu, setMenu] = useState<string | null>(null);
  const [upd, setUpd] = useState(false);
  const [topOpen, setTopOpen] = useState<TopOpen>("");
  const [onb, setOnb] = useState(0);
  const [updPhase, setUpdPhase] = useState<UpdPhase>("latest");
  const [updKit, setUpdKit] = useState(true);
  const updBtn = useRef<HTMLButtonElement>(null);
  const closeUpd = () => { setUpd(false); updBtn.current?.focus(); };
  const hasUpdate = updPhase === "idle" || updPhase === "down" || updPhase === "kit" || updPhase === "restart";
  const filterRef = useRef<HTMLInputElement>(null);
  const palRef = useRef<HTMLInputElement>(null);

  const phoneReady = prep >= PREP.length || scn === "emdia" || scn === "update";
  const projects = useMemo(() => makeProjects(scn === "update" ? "emdia" : scn, phoneReady), [scn, phoneReady]);
  const decisions = scn === "decisoes" ? DECISIONS : [];
  const pickScn = (v: Scn) => { setScn(v); setUpd(v === "update"); setUpdPhase(v === "update" ? "idle" : "latest"); setFilter("all"); setPrep(-1); setQ(""); setDev([]); setMenu(null); setPalette(false); };

  useEffect(() => { if (prep < 0 || prep >= PREP.length) return; const t = setTimeout(() => setPrep(prep + 1), 850); return () => clearTimeout(t); }, [prep]);
  useEffect(() => { if (prep === PREP.length) setToast("Project phone set. Now all we have to do is create the first sprint."); }, [prep]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3000); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { if (palette) palRef.current?.focus(); }, [palette]);

  const ready = projects.filter((p) => p.git && p.init);
  const waiting = sum(ready.map((p) => p.waiting)), agents = sum(ready.map((p) => p.agents)), open = sum(ready.map((p) => p.open));
  const cost = sum(ready.map((p) => p.cost)), before = sum(ready.map((p) => p.costBefore));
  const costDays = [0, 1, 2, 3, 4, 5, 6].map((i) => sum(ready.map((p) => p.costByDay[i] ?? 0)));
  const delta = before ? Math.round(((cost - before) / before) * 100) : null;
  const idleOf = (p: Proj) => stateOf(p) === "start" || stateOf(p) === "nosprint";
  const counts: Record<Filter, number> = { all: projects.length, you: projects.filter((p) => p.waiting > 0).length, bad: projects.filter((p) => stateOf(p) === "bad").length, agent: projects.filter((p) => p.agents > 0).length, ok: projects.filter((p) => stateOf(p) === "ok").length, idle: projects.filter(idleOf).length };
  const shown = projects
    .filter((p) => filter === "all" || (filter === "you" ? p.waiting > 0 : filter === "agent" ? p.agents > 0 : filter === "bad" ? stateOf(p) === "bad" : filter === "ok" ? stateOf(p) === "ok" : idleOf(p)))
    .filter((p) => dev.length === 0 || dev.some((d) => p.people.includes(d)))
    .filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => order === "nome" ? a.name.localeCompare(b.name) : order === "prioridade" ? SM[stateOf(a)].rank - SM[stateOf(b)].rank : 0);

  const say = (m: string) => setToast(m);
  const act = (p: Proj) => {
    const k = stateOf(p);
    if (k === "start") { if (prep < 0) setPrep(0); return; }
    say(k === "you" ? "Abre /p/" + p.id + "in the project decision queue" : k === "agent" ? "Abre /p/" + p.id + "/c/…/live" : k === "nosprint" ? "Abre /p/" + p.id + "/sprints (nova sprint)" : "Abre /p/" + p.id + " (Home e cards)");
  };

  const cmds = [
    { l: "Novo projeto · abrir pasta…", h: "N", run: () => say("Open the Open Project dialog (OpenProject)") },
    ...decisions.map((d) => ({ l: d.id + " · " + d.title, h: "espera você", run: () => say("Abre /p/" + d.pid + "/c/" + d.id + "/review") })),
    ...ready.map((p) => ({ l: "Projeto " + p.name, h: p.path, run: () => say("Abre /p/" + p.id) })),
    { l: "Filter: Just what you expect", h: "", run: () => setFilter("you") },
    { l: "Ver como lista", h: "G", run: () => setView("lista") },
    { l: "Settings", h: "language, code theme, flow", run: () => say("Open settings") },
  ].filter((c) => !pq || (c.l + " " + c.h).toLowerCase().includes(pq.toLowerCase()));
  const runCmd = (i: number) => { const c = cmds[i]; if (c) { setPalette(false); setPq(""); c.run(); } };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement).tagName;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((v) => !v); setPi(0); return; }
    if (e.key === "Escape") { setPalette(false); setMenu(null); if (upd) closeUpd(); return; }
    if (tag === "INPUT" || tag === "SELECT") return;
    if (e.key === "/") { e.preventDefault(); filterRef.current?.focus(); }
    if (e.key.toLowerCase() === "g") setView((v) => (v === "grade" ? "lista" : "grade"));
    if (e.key.toLowerCase() === "n") say("Open the Open Project dialog (OpenProject)");
  };

  const chip = (p: Proj) => { const k = stateOf(p); return <span style={{ display: "inline-flex", alignItems: "center", gap: 7, minWidth: 0, fontSize: 12.5, fontWeight: 550, color: k === "ok" ? C.okInk : k === "you" ? C.youInk : k === "bad" ? "#fca5a5" : k === "agent" ? C.agentInk : k === "start" ? C.lilac : C.muted }}><span className={k === "agent" ? "om-pulse" : ""} style={{ width: 8, height: 8, borderRadius: 4, background: SM[k].color, flex: "none" }} /><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{chipText(p, k)}</span></span>; };
  const people = (p: Proj) => <span style={{ display: "inline-flex" }}>{p.people.map((x, i) => <span key={x} style={{ width: 26, height: 26, borderRadius: 13, background: i === 0 ? "#2b2470" : C.raised, color: i === 0 ? "#ddd6fe" : C.text2, fontSize: 10, fontWeight: 700, display: "grid", placeItems: "center", marginLeft: i ? -7 : 0, boxShadow: "0 0 0 2px " + C.panel }}>{x}</span>)}</span>;
  const badge = (p: Proj, s = 40) => <span style={{ width: s, height: s, borderRadius: s * 0.3, display: "grid", placeItems: "center", flex: "none", color: "#fff", fontWeight: 700, fontSize: s * 0.36, background: "linear-gradient(135deg," + p.hue[0] + "," + p.hue[1] + ")" }}>{p.badge}</span>;
  const menuBtn = (p: Proj) => (
    <span style={{ position: "relative" }}>
      <button aria-label={"More shares of" + p.name} onClick={(e) => { e.stopPropagation(); setMenu(menu === p.id ? null : p.id); }} style={{ width: 30, height: 30, borderRadius: 8, border: 0, background: menu === p.id ? C.raised : "transparent", color: C.muted, display: "grid", placeItems: "center" }}><Ico n="more" s={18} /></button>
      {menu === p.id && <div role="menu" onClick={(e) => e.stopPropagation()} style={{ position: "absolute", right: 0, top: 34, zIndex: 20, minWidth: 250, background: C.raised, border: "1px solid " + C.line2, borderRadius: 12, padding: 6, boxShadow: "0 16px 40px -8px #000c" }}>
        {["Abrir no editor", "Mostrar a pasta", "Atualizar os arquivos deste projeto", "Remove from list pois (does not delete anything)"].map((t, i) => <button key={t} role="menuitem" className="om-row" onClick={() => { setMenu(null); say(t); }} style={{ display: "block", width: "100%", textAlign: "left", padding: "8px 10px", border: 0, borderRadius: 8, background: "transparent", fontSize: 13, color: i === 3 ? "#fca5a5" : C.text2 }}>{t}</button>)}
      </div>}
    </span>
  );
  const cta = (p: Proj) => { const k = stateOf(p); const busy = k === "start" && prep >= 0 && prep < PREP.length; const st = k === "you" ? bs(C.you, "#1a1206") : k === "start" ? bs("linear-gradient(135deg," + C.violet + "," + C.violet2 + ")", "#fff", { boxShadow: "0 6px 20px -6px #7c6cffb3" }) : k === "agent" ? bs(C.raised, C.text, { border: "1px solid " + C.line }) : bs(C.raised, C.text, { border: "1px solid " + C.line2 }); return <button className={k === "agent" ? "om-b om-cta om-cta-live" : "om-b om-cta"} disabled={busy} onClick={(e) => { e.stopPropagation(); act(p); }} style={{ ...st, opacity: busy ? 0.7 : 1 }}>{k === "agent" && <span className="om-pulse om-live-dot" aria-hidden="true" />}{busy ? "Preparando… " + (prep + 1) + " de " + PREP.length : actText(p, k)}{!busy && k !== "start" && <Ico n="arrow" s={14} />}</button>; };

  const startBody = (p: Proj) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <span style={{ fontSize: 12, color: C.faint, fontFamily: theme.font.mono, overflowWrap: "anywhere" }}>{p.path}</span>
      <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
        {PREP.map((t, i) => { const done = prep > i, now = prep === i; return <div key={t} style={{ display: "flex", alignItems: "center", gap: 9, fontSize: 13, color: done ? C.okInk : now ? C.text : C.muted }}><span className={now ? "om-pulse" : ""} style={{ width: 18, height: 18, borderRadius: 9, flex: "none", display: "grid", placeItems: "center", border: "1.5px solid " + (done ? C.ok : now ? C.violet : C.line2), background: done ? "#0f1f17" : "transparent" }}>{done && <Ico n="check" s={11} c={C.ok} />}</span>{i === 0 && p.git ? "git already exists: nothing to do" : t}</div>; })}
      </div>
      <span style={{ fontSize: 12, color: C.faint }}>Nothing is copied: the orchid uses its own folder.</span>
    </div>
  );

  const card = (p: Proj) => {
    const k = stateOf(p); const d = p.costBefore ? Math.round(((p.cost - p.costBefore) / p.costBefore) * 100) : null;
    const bg = C.panel;
    return (
      <article key={p.id} className="om-card" onClick={() => act(p)} title={"Faixa: " + STATE_NAME[k]} style={{ ...panel, background: bg, cursor: "pointer", padding: "20px 20px 18px 22px", display: "flex", flexDirection: "column", gap: 14, position: "relative", height: 340, overflow: "hidden", boxShadow: stripOf(STRIP[k]), border: k === "start" ? "1px dashed #4a5688" : "1px solid " + C.line }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {badge(p)}
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 16, ...ttl, letterSpacing: "-0.01em" }}>{p.name}</div>
            <div style={{ fontSize: 12.5, fontWeight: 500, color: C.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{k === "start" ? "Not yet an orchid project" : [p.stack, p.sprint ? "Sprint 1" : ""].filter(Boolean).join(" · ") || "Stack not yet read"}</div>
          </div>
          {menuBtn(p)}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "nowrap", minHeight: 26 }}>{chip(p)}<span style={{ marginLeft: "auto" }}>{people(p)}</span></div>
        {k === "start" ? startBody(p) : (<>
          {p.sprint ? <div style={{ minHeight: 44 }}><div style={{ display: "flex", justifyContent: "space-between", ...lab, marginBottom: 6 }}><span>Sprint 1</span><span className="om-n">dia {p.sprint.day} de {p.sprint.total}</span></div><div style={{ height: 6, borderRadius: 3, background: C.raised }}><div style={{ width: (p.sprint.day / p.sprint.total) * 100 + "%", height: "100%", borderRadius: 3, background: "#8a93b8" }} /></div></div>
            : <div style={{ ...lab, minHeight: 44, display: "flex", alignItems: "center", padding: "6px 10px", border: "1px dashed " + C.line2, borderRadius: 10 }}>No active sprint. Create the next one for the agents to start.</div>}
          <div style={{ display: "grid", gridTemplateColumns: "auto auto minmax(0, 1fr)", gap: "0 14px" }}>
            <div style={{ minWidth: 0 }}><div style={{ ...lab, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Em andamento</div><div style={{ display: "flex", alignItems: "center", gap: 8, height: 32 }}><b className="om-n" style={{ fontSize: 24, fontWeight: 700 }}>{p.open}</b><div style={{ flex: 1, maxWidth: 56, minWidth: 24 }}><Spark values={p.openByDay} color={C.faint} /></div></div><div style={{ height: 18 }} /></div>
            <div style={{ minWidth: 0 }}><div style={{ ...lab, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Esperam você</div><div style={{ display: "flex", alignItems: "center", height: 32 }}><b className="om-n" style={{ fontSize: 24, fontWeight: 700, color: C.you }}>{p.waiting}</b></div><div style={{ height: 18, fontSize: 12, color: C.agentInk, whiteSpace: "nowrap" }}>{p.agents > 0 ? p.agents + " com agentes" : ""}</div></div>
            <div style={{ minWidth: 0 }}><div style={{ ...lab, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Custo IA · 7d</div><div style={{ display: "flex", alignItems: "center", gap: 8, height: 32 }}><b className="om-n" style={{ fontSize: 18, fontWeight: 700, whiteSpace: "nowrap" }}>{usd(p.cost)}</b><div style={{ flex: 1, maxWidth: 44, minWidth: 20 }}><Spark values={p.costByDay} color={C.faint} /></div></div><div className="om-ell" style={{ height: 18, fontSize: 12, color: C.faint }}>{d === null ? (p.cost ? "no basis for comparison" : "nenhum uso de IA") : (d > 0 ? "+" : "") + d + "% vs. semana anterior"}</div></div>
          </div>
        </>)}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: "auto", paddingTop: 2 }}>{cta(p)}</div>
      </article>
    );
  };

  const dash = <span style={{ color: C.faint }}>–</span>;
  const accent = (k: SK) => STRIP[k];
  const listHead = (
    <div className="om-tr om-th" role="row">
      <span role="columnheader">Projeto</span>
      <span role="columnheader">Status</span>
      <span role="columnheader" className="om-c-sprint">Sprint</span>
      <span role="columnheader" className="om-c-num om-c-open" title="Em andamento">Em andamento</span>
      <span role="columnheader" className="om-c-num om-c-wait">Esperam você</span>
      <span role="columnheader" className="om-c-num om-c-cost">Custo 7d</span>
      <span role="columnheader" className="om-c-team">Equipe</span>
      <span role="columnheader" className="om-c-act"><span className="om-sr">Actions</span></span>
    </div>
  );
  const rowItem = (p: Proj, first = false, last = false) => {
    const k = stateOf(p);
    const ready = k !== "start";
    return (
      <div key={p.id} className="om-tr om-row" role="row" title={"Faixa: " + STATE_NAME[k]} onClick={() => act(p)} style={{ borderBottomLeftRadius: last ? 15 : 0, borderBottomRightRadius: last ? 15 : 0 }}>
        <span aria-hidden="true" style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 3, background: accent(k), borderBottomLeftRadius: last ? 15 : 0 }} />
        <div className="om-td om-c-proj" role="cell">
          {badge(p, 34)}
          <div style={{ minWidth: 0 }}>
            <div className="om-ell" style={{ ...ttl }}>{p.name}</div>
            <div className="om-ell" style={{ fontSize: 12, color: C.muted }}>{k === "start" ? "Not yet an orchid project" : p.stack || "Stack not yet read"}</div>
          </div>
        </div>
        <div className="om-td" role="cell">{chip(p)}</div>
        <div className="om-td om-c-sprint om-n" role="cell" style={{ fontSize: 13, color: C.text2 }}>{ready && p.sprint ? <>Sprint 1 <span style={{ color: C.muted }}>· dia {p.sprint.day}/{p.sprint.total}</span></> : ready ? <span style={{ color: C.muted }}>Sem sprint</span> : dash}</div>
        <div className="om-td om-c-num om-c-open om-n" role="cell"><b style={{ fontSize: 16, fontWeight: 700 }}>{ready ? p.open : dash}</b></div>
        <div className="om-td om-c-num om-c-wait om-n" role="cell"><b style={{ fontSize: 16, fontWeight: 700, color: ready ? C.you : C.faint }}>{ready ? p.waiting : dash}</b></div>
        <div className="om-td om-c-num om-c-cost om-n" role="cell"><b style={{ fontSize: 14, fontWeight: 650 }}>{ready ? usd(p.cost) : dash}</b></div>
        <div className="om-td om-c-team" role="cell">{people(p)}</div>
        <div className="om-td om-c-act" role="cell">{cta(p)}{menuBtn(p)}</div>
      </div>
    );
  };

  const kpi = (label: string, value: string, sub: string, color: string, onClick?: () => void, spark?: number[]) => (
    <button key={label} onClick={onClick} className="om-card" style={{ ...panel, flex: "1 1 180px", minWidth: 0, height: 112, overflow: "hidden", boxShadow: stripOf(color === C.you ? C.you : color === C.agentInk ? C.agent : NEUTRAL), padding: "14px 16px 14px 18px", textAlign: "left", cursor: onClick ? "pointer" : "default", display: "flex", flexDirection: "column", gap: 2 }}>
      <span style={{ ...lab, ...ttl, fontSize: 12.5 }}>{label}</span>
      <span style={{ display: "flex", alignItems: "center", gap: 10 }}><b className="om-n" style={{ fontSize: 28, fontWeight: 700, letterSpacing: "-0.02em", color }}>{value}</b>{spark && <div style={{ flex: 1, maxWidth: 70 }}><Spark values={spark} color={C.faint} h={30} /></div>}</span>
      <span style={{ fontSize: 12, color: C.faint }}>{sub}</span>
    </button>
  );

  const errs = projects.filter((p) => stateOf(p) === "bad").length;
  const hello = errs > 0 ? errs + (errs === 1 ? " projeto com erro no agente." : " projetos com erro no agente.") + (waiting > 0 ? " " + waiting + (waiting === 1 ? "decision awaits you." : "decisions await you. Biografia.") : "") : waiting > 0 ? waiting + (waiting === 1 ? "decision ocupa\u00e7\u00e3o" : "publicado decisions await") + " você em " + counts.you + (counts.you === 1 ? " projeto." : " projetos.") : agents > 0 ? agents + (agents === 1 ? "Officer's working." : "Agents are working.") + " Nothing waiting on you agora." : "Tudo em dia. No agents running.";
  const skel = (h: number) => <div className="om-skel" style={{ height: h }} />;

  const main = scn === "carregando" ? (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>{[0, 1, 2, 3].map((i) => <div key={i} style={{ flex: "1 1 180px" }}>{skel(86)}</div>)}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 300px), 1fr))", gap: 16 }}>{[0, 1, 2].map((i) => <div key={i}>{skel(250)}</div>)}</div>
    </div>
  ) : scn === "vazio" ? (
    <div className="om-stp-wrap" style={{ ...panel, padding: "32px 24px 28px", display: "flex", flexDirection: "column", alignItems: "center", gap: 22, background: "radial-gradient(60% 80% at 50% 0%, #8b7bff1c, transparent)," + C.panel }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, textAlign: "center" }}>
        <span style={{ filter: "drop-shadow(0 8px 24px #8b7bff55)" }}><OrchMark size={56} /></span>
        <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>{onb >= 4 ? "Tudo pronto para o primeiro card andar" : "Comece pelo seu primeiro projeto"}</div>
        <div style={{ color: C.muted, maxWidth: 480 }}>{onb >= 4 ? "The project is ready and the first card is already on the board." : "Four steps from the repository to the first delivery. The orchid prepares what is missing."}</div>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10 }}>
          <button type="button" className="om-b" onClick={() => { say(STP[Math.min(onb, 3)].say); setOnb(Math.min(4, onb + 1)); }} style={bs("linear-gradient(135deg," + C.violet + "," + C.violet2 + ")", "#fff", { height: 40, boxShadow: "0 6px 24px -6px #7c6cffb3" })}><Ico n={onb >= 4 ? "arrow" : STP[onb].ic} s={16} />{onb === 0 ? "Open repository folder" : onb >= 4 ? "Abrir o quadro" : "Continuar: " + STP[onb].cta}</button>
          <button type="button" className="om-b" onClick={() => say("Abre a pasta exemplo examples/ do orch")} style={bs("transparent", C.text, { height: 40, border: "1px solid " + C.line2 })}>Explorar um projeto de exemplo</button>
        </div>
      </div>
      <div role="group" aria-label="Simular o progresso" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: C.faint }}>
        <span style={{ marginRight: 4 }}>Simular:</span>
        {["Passo 1", "Passo 2", "Passo 3", "Passo 4", "Done"].map((t, i) => <button key={t} type="button" aria-pressed={onb === i} onClick={() => setOnb(i)} className="om-stp-sim" data-on={onb === i ? "1" : "0"}>{t}</button>)}
      </div>
      <ol className="om-stp" aria-label="Primeiros passos">
        {STP.map((s, i) => { const st = i < onb ? "done" : i === onb ? "now" : "next"; return (
          <li key={s.t} className="om-stp-i" data-state={st} aria-current={st === "now" ? "step" : undefined} style={{ animationDelay: i * 70 + "ms" }}>
            <div className="om-stp-head">
              <span className="om-stp-node" aria-hidden="true">{st === "done" ? <Ico n="check" s={18} c={C.okInk} /> : <Ico n={s.ic} s={18} />}</span>
              {i < STP.length - 1 && <span className="om-stp-line" aria-hidden="true"><span style={{ width: i < onb ? "100%" : "0%", ["--fill"]: i < onb ? "100%" : "0%" } as CSSProperties} /></span>}
            </div>
            <div className="om-stp-card">
              <div style={{ fontSize: 11.5, fontWeight: 600, letterSpacing: ".04em", textTransform: "uppercase", color: st === "done" ? C.okInk : st === "now" ? C.lilac : C.faint }}>Passo {i + 1}{st === "done" ? " · feito" : st === "now" ? " · agora" : ""}</div>
              <div style={{ ...ttl, fontSize: 15 }}>{s.t}</div>
              <div style={{ fontSize: 12.5, color: C.muted, lineHeight: 1.45 }}>{s.d}</div>
              <div className="om-stp-act">
                {st === "now" ? <button type="button" className="om-b" onClick={() => { say(s.say); setOnb(i + 1); }} style={bs("linear-gradient(135deg," + C.violet + "," + C.violet2 + ")", "#fff", { height: 34, width: "100%", justifyContent: "center" })}>{s.cta}</button>
                  : st === "done" ? <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, color: C.okInk }}><Ico n="check" s={14} c={C.okInk} />{s.done}</span>
                  : <span style={{ fontSize: 12.5, color: C.faint }}>Depois: {s.next}</span>}
              </div>
            </div>
          </li>); })}
      </ol>
    </div>
  ) : (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
        {kpi("Esperam você", String(waiting), waiting ? "em " + counts.you + " projeto" : "nada pendente", C.you, () => setFilter("you"))}
        {kpi("Agentes trabalhando", String(agents), agents ? "ao vivo agora" : "nenhum rodando", C.agentInk, () => setFilter("agent"))}
        {kpi("Cards em andamento", String(open), "em " + ready.length + " projetos", C.text)}
        {kpi("Custo de IA · 7 dias", usd(cost), delta === null ? "no basis for comparison" : (delta > 0 ? "+" : "") + delta + "% vs. semana anterior", C.text, undefined, costDays)}
      </div>
      {decisions.length > 0 && (
        <section aria-label="Decision queue" style={{ ...panel, containerType: "inline-size", borderColor: "#3a2f18", background: "linear-gradient(180deg,#f5a5240f," + C.panel + ")", overflow: "hidden" }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, padding: "14px 18px" }}>
            <span className="om-pulse" style={{ width: 9, height: 9, borderRadius: 5, background: C.you }} />
            <b style={{ fontSize: 15, ...ttl }}>Waiting for you</b><span style={{ ...lab }}>{decisions.length} decisions · oldest first</span>
            <button className="om-b" onClick={() => say("Open /p/orch-demo/c/OD-09/review and move on to the next")} style={bs(C.you, "#1a1206", { marginLeft: "auto" })}>Revisar em sequência<Ico n="arrow" s={14} /></button>
          </div>
          {[...decisions].reverse().map((d) => { const open = openDec === d.id; return (
            <div key={d.id} className={open ? "om-dec om-dec-open" : "om-dec"} style={{ borderTop: "1px solid #2a2415", boxShadow: stripOf(C.you) }}>
              <div className="om-dec-top" role="button" tabIndex={0} aria-expanded={open} aria-controls={"dec-" + d.id} onClick={() => setOpenDec(open ? null : d.id)} onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); setOpenDec(open ? null : d.id); } }}>
                <span className="om-dec-id" style={{ fontFamily: theme.font.mono, fontSize: 12, lineHeight: "20px", color: C.youInk }}>{d.id}</span>
                <span className="om-dec-title" style={{ fontWeight: 600, lineHeight: "20px", minWidth: 0, display: "flex", alignItems: "center", gap: 8 }}><TypeChip type={d.type} /><span className="om-ell" style={{ minWidth: 0 }}>{d.title}</span></span>
                <span className="om-dec-proj"><span className="om-ell" style={{ display: "inline-block", maxWidth: "100%", fontSize: 12, lineHeight: "18px", padding: "2px 8px", borderRadius: 6, background: C.raised, border: "1px solid " + C.line2, color: C.text2 }}>{d.pid}</span></span>
                <span className="om-dec-phase om-ell" style={{ fontSize: 12.5, lineHeight: "20px", color: C.muted, minWidth: 0 }}>{d.phase} · {d.ask}</span>
                <span className="om-dec-age om-n" style={{ fontSize: 12, lineHeight: "20px", color: C.faint, textAlign: "right", whiteSpace: "nowrap" }}>{d.age}</span>
                <span className="om-dec-chev" aria-hidden="true"><span style={{ display: "block", lineHeight: 0, transform: open ? "rotate(90deg)" : "none", transition: "transform .15s ease, color .15s ease" }}><Ico n="chev" s={16} /></span></span>
              </div>
              {open && <div id={"dec-" + d.id} className="om-dec-detail">
                <span style={{ color: C.text2, fontSize: 13, lineHeight: "20px", flex: "1 1 260px", minWidth: 0, display: "flex", alignItems: "center", minHeight: 36 }}>{d.detail}</span>
                <button className="om-b" onClick={() => say("Abre /p/" + d.pid + "/c/" + d.id + "/review")} style={bs(C.you, "#1a1206", { height: 36, margin: 0 })}>Open revision</button>
                <button className="om-b" onClick={() => say("Abre /p/" + d.pid + "/c/" + d.id)} style={bs("transparent", C.muted, { height: 36, margin: 0, border: "1px solid " + C.line2 })}>Abrir card</button>
              </div>}
            </div>
          ); })}
        </section>
      )}
      <div className="om-filterstack" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="om-filters">
        <FilterField inputRef={filterRef} value={q} onValue={setQ} placeholder="Search or filter…" label="Buscar ou filtrar projetos"
          sections={[
            { id: "h-ord", title: "Prioridade", value: order, onChange: (k) => setOrder(k as "prioridade" | "recentes" | "nome"), options: [{ k: "prioridade", label: "Prioridade" }, { k: "recentes", label: "Mais recentes" }, { k: "nome", label: "Nome (A–Z)" }] },
          ]}
          tokens={[...(dev.length ? [{ id: "time", label: peopleToken("Time", dev, H_PEOPLE), onRemove: () => setDev([]) }] : []), ...(order !== "prioridade" ? [{ id: "ord", label: "Ordem: " + (order === "recentes" ? "Mais recentes" : "Nome (A–Z)"), onRemove: () => setOrder("prioridade") }] : [])]}
          onClear={() => { setDev([]); setOrder("prioridade"); }}
          people={{ id: "h-time", title: "Time", people: H_PEOPLE, selected: dev, onChange: (ids) => setDev(ids) }} />
        <span style={{ marginLeft: "auto" }} />
        
        <div className="sg sg-acts" role="group" aria-label="Actions">
          <LegendButton items={LEGEND_HOME} title="Legenda das cores" foot="Passe o mouse sobre a faixa de um card para ver o estado." />
        </div>
      </div>
      <div className="om-states" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, minWidth: 0 }}>
        <SegGroup scroll tabs label="Situation" value={filter} onChange={(k) => setFilter(k)} items={[{ k: "all", label: "Todos", count: counts.all }, { k: "you", label: "Needs you", count: counts.you, bar: C.you, ink: C.youInk }, { k: "bad", label: "With errors", count: counts.bad, bar: C.bad, ink: "#fca5a5" }, { k: "agent", label: "Agentes", count: counts.agent, bar: C.agent, ink: C.agentInk }, { k: "ok", label: "Em dia", count: counts.ok, bar: C.ok, ink: C.okInk }, { k: "idle", label: "Parados", count: counts.idle, bar: NEUTRAL }]} />
        <div style={{ marginLeft: "auto", display: "flex" }}><SegGroup label="Preview" value={view} onChange={(v) => setView(v)} items={[{ k: "grade", icon: <Ico n="grid" s={16} />, aria: "Ver em grade" }, { k: "lista", icon: <Ico n="list" s={16} />, aria: "Ver em lista" }]} /></div>
      </div>
      </div>
      {shown.length === 0 ? <div style={{ ...panel, padding: 28, textAlign: "center", color: C.muted }}>Nenhum projeto neste filtro. <button onClick={() => { setFilter("all"); setQ(""); setDev([]); }} style={{ border: 0, background: "none", color: C.violet, textDecoration: "underline" }}>Limpar filtros</button></div>
        : view === "grade" ? <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 300px), 1fr))", gap: 16, alignItems: "stretch" }}>{shown.map(card)}</div>
        : <div className="om-list" style={{ ...panel }} role="table" aria-label="Projects">{listHead}{shown.map((p, i) => rowItem(p, i === 0, i === shown.length - 1))}</div>}
    </div>
  );

  const side = scn === "carregando" || scn === "vazio" ? null : (
    <aside>
      <div className="om-grow" style={{ ...panel, padding: 16 }}>
        <div style={{ ...ttl, marginBottom: 10 }}>Agora</div>
        {agents > 0 ? LIVE.map((l) => <div key={l.card} style={{ display: "flex", gap: 10, padding: "8px 0", borderTop: "1px solid " + C.line }}><span className="om-pulse" style={{ width: 8, height: 8, borderRadius: 4, background: C.agent, marginTop: 6, flex: "none" }} /><div style={{ minWidth: 0 }}><div style={{ fontSize: 13 }}><span style={{ fontFamily: theme.font.mono, color: C.agentInk }}>{l.card}</span> · {l.pid}</div><div style={{ fontSize: 12.5, color: C.muted }}>{l.text}</div></div></div>)
          : <div style={{ fontSize: 13, color: C.muted }}>At agents running. When a card is in progress, the agent's latest action appears here.</div>}
      </div>
      <div className="om-grow" style={{ ...panel, padding: 16 }}>
        <div style={{ ...ttl, marginBottom: 10 }}>Atividade recente</div>
        {[(waiting ? "OD-12 · plano de desenvolvimento pronto" : agents ? "OD-12 · agente implementando a tarefa 3" : "OD-12 \u00b7 delivered in approval"), "OD-09 \u00b7 code review completed", "calculator · sprint 1 chegou ao dia 2", "phone · pasta adicionada ao studio"].map((t, i) => <div key={t} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "7px 0", borderTop: i ? "1px solid " + C.line : "none", fontSize: 12.5, color: C.text2 }}><span>{t}</span><span style={{ color: C.faint, whiteSpace: "nowrap" }}>{["12 min", "1 h", "hoje", "ontem"][i]}</span></div>)}
      </div>
      <div className="om-fixed" style={{ ...panel, padding: 16 }}>
        <div style={{ ...ttl, marginBottom: 10 }}>Atalhos</div>
        {[["⌘K", "Paleta de comandos"], ["/", "Filtrar projetos"], ["G", "Grade ou lista"], ["N", "Novo projeto"]].map(([k, t]) => <div key={k} style={{ display: "flex", alignItems: "center", gap: 10, padding: "4px 0", fontSize: 12.5, color: C.muted }}><span style={{ fontFamily: theme.font.mono, fontSize: 11, padding: "1px 6px", borderRadius: 5, border: "1px solid #3a4468", color: C.text2 }}>{k}</span>{t}</div>)}
      </div>
    </aside>
  );

  return (
    <div>
      <style>{CSS + HOME_CSS + TB_CSS + DS_CSS + LG_CSS + SG_CSS + FF_CSS + PC_CSS + DOC_CSS}</style>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, marginBottom: 12 }}>
        <Segmented<Scn> options={[{ value: "decisoes", label: "With decisions" }, { value: "agentes", label: "Agents running" }, { value: "emdia", label: "Tudo em dia" }, { value: "erro", label: "With errors" }, { value: "vazio", label: "Primeiro uso" }, { value: "carregando", label: "Carregando" }, { value: "update", label: "Update available" }]} value={scn} onChange={pickScn} />
      </div>
      <div style={{ fontSize: 12.5, color: theme.text.tertiary, marginBottom: 10 }}>illustrative data. Click on the mockup and test </div>
      <div className="om" tabIndex={0} onKeyDown={onKey} onClick={() => { setMenu(null); setUpd(false); setTopOpen(""); }} style={{ position: "relative", background: "radial-gradient(60% 35% at 85% -8%, #8b7bff26, transparent)," + C.bg, color: C.text, border: "1px solid " + C.line, borderRadius: 18, overflow: "hidden", colorScheme: "dark", fontFamily: theme.font.family, fontSize: 14, lineHeight: 1.5, outline: "none" }}>
        <TopBar mono={theme.font.mono} say={say} open={topOpen} onOpen={(k) => { setUpd(false); setTopOpen(k); }} onSearch={() => { setPalette(true); setPi(0); }} extra={<span className="tb-new" style={{ display: "inline-flex", marginRight: 8 }}><Button v="primary" icon="plus" onClick={() => say("Open the Open Project dialog (OpenProject)")}>Novo projeto</Button></span>} />
        <div style={{ display: "flex", alignItems: "stretch" }}>
          <nav aria-label="Main navigation" style={{ flex: "0 0 52px", borderRight: "1px solid " + C.line, background: C.rail, display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: "14px 0" }}>
            <span className="om-rail-item om-rail-on" aria-label="Projects" aria-current="page" style={{ width: 36, height: 36, borderRadius: 11, display: "grid", placeItems: "center", color: "#fff", position: "relative", background: "linear-gradient(135deg," + C.violet + "," + C.violet2 + ")" }}><Ico n="folder" s={18} />{waiting > 0 && <span style={{ position: "absolute", top: -4, right: -4, minWidth: 16, height: 16, borderRadius: 8, background: C.you, color: C.bg, fontSize: 10, fontWeight: 700, display: "grid", placeItems: "center", padding: "0 4px" }}>{waiting}</span>}</span>
            <span className="om-rail-item" aria-label="Terminal" style={{ width: 36, height: 36, display: "grid", placeItems: "center", color: C.faint, position: "relative" }}><Ico n="term" s={18} /></span>
            <button ref={updBtn} type="button" className={"om-upd-btn" + (upd ? " om-on" : "")} data-state={upd ? "open" : "closed"} aria-label={hasUpdate ? "Orchid update: version 2.13.0 available" : "Orchid update: you are in the latest version"} aria-haspopup="dialog" aria-expanded={upd} data-tip={hasUpdate ? "New version 2.13.0" : "Updates chamin\u00e9"} onClick={(e) => { e.stopPropagation(); setTopOpen(""); setUpd(!upd); }}><Ico n="update" s={20} force={upd ? "#4338ca" : undefined} />{hasUpdate && <span className="om-upd-dot" aria-hidden="true" />}</button>
          </nav>
          <div style={{ flex: "1 1 0", minWidth: 0, padding: "22px 24px 26px", display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: 12 }}>
              <div style={{ flex: "1 1 280px" }}>
                <h2 style={{ margin: 0, fontSize: 28, fontWeight: 700, letterSpacing: "-0.025em" }}>Boa tarde, Wellintton</h2>
                <div style={{ color: C.muted, fontSize: 15 }}>{scn === "vazio" ? "Especifique. Orquestre. Revise. Entregue." : scn === "carregando" ? "Carregando seus projetos…" : hello}</div>
              </div>
            </div>
            <div className="om-cq"><div className={side ? "om-layout om-has-side" : "om-layout"}>
              <div style={{ minWidth: 0 }}>{main}</div>
              {side && <div className="om-side">{side}</div>}
            </div></div>
          </div>
        </div>
        <footer style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 0", padding: "8px 20px", borderTop: "1px solid " + C.line, background: "#0a0e1d", colorScheme: "dark", fontSize: 12.5, color: C.muted }}>
          <span><b style={{ color: C.text }}>{projects.length} {projects.length === 1 ? "projeto" : "projetos"}</b></span>
          <span aria-hidden="true" style={{ width: 1, height: 12, background: C.line2, margin: "0 12px", flex: "none", display: "inline-block" }} />
          <span style={{ color: C.text2 }}><span className={agents ? "om-pulse" : ""} style={{ display: "inline-block", width: 7, height: 7, borderRadius: 4, background: C.agent, marginRight: 6 }} />{agents ? agents + " agentes trabalhando" : "No agents running"}</span>
          {waiting > 0 && <><span aria-hidden="true" style={{ width: 1, height: 12, background: C.line2, margin: "0 12px", flex: "none", display: "inline-block" }} /><span style={{ color: C.youInk }}>{waiting} {waiting === 1 ? "decision waits" : "decisions await"} você</span></>}
          <span style={{ marginLeft: "auto" }} />{hasUpdate && <><button type="button" onClick={(e) => { e.stopPropagation(); setUpd(true); }} style={{ border: 0, background: "none", padding: 0, color: "#c4b5fd", fontSize: 12.5, fontWeight: 600 }}>New version 2.13.0</button><span aria-hidden="true" style={{ width: 1, height: 12, background: C.line2, margin: "0 12px", flex: "none", display: "inline-block" }} /></>}<span style={{ color: C.faint }}>orch {updPhase === "done" ? "2.13.0" : "2.12.0"}</span>
        {upd && <UpdateCenter phase={updPhase} setPhase={setUpdPhase} kit={updKit} setKit={setUpdKit} onClose={closeUpd} say={(m: string) => setToast(m)} mono={theme.font.mono} />}
        </footer>
        {palette && (
          <div onMouseDown={(e) => { if (e.target === e.currentTarget) setPalette(false); }} style={{ position: "absolute", inset: 0, background: "#04060ccc", display: "flex", justifyContent: "center", alignItems: "flex-start", padding: "70px 16px", zIndex: 40 }}>
            <div role="dialog" aria-label="Paleta de comandos" style={{ width: "100%", maxWidth: 520, background: C.panel2, border: "1px solid " + C.line2, borderRadius: 16, overflow: "hidden", boxShadow: "0 30px 80px -10px #000" }}>
              <input ref={palRef} value={pq} onChange={(e) => { setPq(e.target.value); setPi(0); }} onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setPi(Math.min(pi + 1, cmds.length - 1)); } if (e.key === "ArrowUp") { e.preventDefault(); setPi(Math.max(pi - 1, 0)); } if (e.key === "Enter") runCmd(pi); if (e.key === "Escape") setPalette(false); }} placeholder="Search card, project or action..." className="om-pal" style={{ width: "100%", height: 48, padding: "0 16px", border: 0, borderBottom: "1px solid " + C.line2, background: "transparent", outline: "none", fontSize: 15 }} />
              <div style={{ maxHeight: 280, overflow: "auto", padding: 6 }}>
                {cmds.map((c, i) => <div key={c.l} role="option" aria-selected={i === pi} onMouseEnter={() => setPi(i)} onClick={() => runCmd(i)} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 12px", borderRadius: 10, cursor: "pointer", background: i === pi ? C.raised : "transparent", fontSize: 13.5 }}><span style={{ flex: 1, minWidth: 0 }}>{c.l}</span><span style={{ fontSize: 11.5, color: C.faint }}>{c.h}</span></div>)}
                {cmds.length === 0 && <div style={{ padding: 14, color: C.muted, fontSize: 13 }}>Nada encontrado para essa busca.</div>}
              </div>
            </div>
          </div>
        )}
        <Toast text={toast} />
      </div>
    </div>
  );
}
// Pill and Btn: Oldânio names of lots lots, now they only point to Status Bebê and Button.
function Pill({ t, children, noDot }: { t: Tone; children: ReactNode; pulse?: boolean; noDot?: boolean }) { return <StatusChip t={t} noBar={noDot}>{children}</StatusChip>; }
type BK = "you" | "primary" | "outline" | "ghost" | "danger";
function Btn({ k = "outline", icon, children, onClick, h = 36, disabled, title, full, iconRight }: { k?: BK; icon?: string; children?: ReactNode; onClick?: () => void; h?: number; disabled?: boolean; title?: string; full?: boolean; iconRight?: string }) {
  const v: Record<BK, BtnV> = { you: "you", primary: "primary", outline: "neutral", ghost: "ghost", danger: "destructive" };
  return <Button v={v[k]} size={h <= 32 ? 32 : 36} icon={icon} iconRight={iconRight} onClick={onClick} disabled={disabled} title={title} full={full}>{children}</Button>;
}
function Panel({ title, icon, right, children, pad = 16, style, sub }: { title?: ReactNode; icon?: string; right?: ReactNode; children?: ReactNode; pad?: number; style?: CSSProperties; sub?: ReactNode }) {
  return <section style={{ ...panel, display: "flex", flexDirection: "column", minWidth: 0, ...style }}>
    {title && <div style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 52, padding: "0 16px", borderBottom: "1px solid " + C.line }}>
      {icon && <span style={{ color: C.muted, display: "grid", placeItems: "center" }}><I n={icon} s={16} /></span>}
      <div style={{ minWidth: 0, flex: 1 }}><div style={{ ...ttl, fontSize: 14 }}>{title}</div>{sub && <div className="om-ell" style={{ fontSize: 12, color: C.faint }}>{sub}</div>}</div>{right}</div>}
    <div style={{ padding: pad, display: "flex", flexDirection: "column", gap: 12, minWidth: 0, flex: 1 }}>{children}</div>
  </section>;
}
function Empty(p: { icon: string; title: string; text: string; children?: ReactNode }) { return <EmptyState {...p} />; }
function Skel(p: { h?: number; w?: number | string; r?: number }) { return <Skeleton {...p} />; }
function ErrBox({ title, text, onRetry }: { title: string; text: string; onRetry: () => void }) {
  return <div role="alert" style={{ ...panel, borderColor: "#f8717150", padding: 18, display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
    <span style={{ width: 40, height: 40, borderRadius: 12, display: "grid", placeItems: "center", background: C.raised, border: "1px solid #f8717150", color: "#fca5a5", flex: "none" }}><I n="alert" s={20} /></span>
    <div style={{ flex: "1 1 260px", minWidth: 0 }}><div style={{ ...ttl, fontSize: 15 }}>{title}</div><div style={{ fontSize: 13, color: C.muted }}>{text}</div></div>
    <Btn k="primary" icon="refresh" onClick={onRetry}>Tentar de novo</Btn>
  </div>;
}
function Seg<T extends string>({ options, value, onChange, label }: { options: { v: T; l: string; n?: number; icon?: string; tone?: Tone }[]; value: T; onChange: (v: T) => void; label: string }) {
  return <SegGroup<T> label={label} value={value} onChange={onChange} scroll items={options.map((o) => ({ k: o.v, label: o.l, count: o.n, icon: o.icon ? <I n={o.icon} s={14} /> : undefined, bar: o.tone && o.tone !== "neutral" ? TONE[o.tone].dot : undefined }))} />;
}
function Dialog({ title, sub, icon, onClose, children, foot, w = 560, iconTone = "violet" }: { title: string; sub?: string; icon: string; onClose: () => void; children: ReactNode; foot?: ReactNode; w?: number; iconTone?: Tone }) {
  return <div onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }} style={{ position: "absolute", inset: 0, background: "#04060ccc", display: "flex", justifyContent: "center", alignItems: "flex-start", padding: "56px 16px", zIndex: 40, overflow: "auto" }}>
    <div role="dialog" aria-label={title} className="ox-pop" style={{ width: "100%", maxWidth: w, background: C.panel2, border: "1px solid " + C.line2, borderRadius: 18, boxShadow: "0 30px 80px -10px #000", display: "flex", flexDirection: "column", overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "16px 18px", borderBottom: "1px solid " + C.line }}>
        <span style={{ width: 36, height: 36, borderRadius: 11, display: "grid", placeItems: "center", background: TONE[iconTone].bg, border: "1px solid " + TONE[iconTone].bd, color: TONE[iconTone].ink, flex: "none" }}><I n={icon} s={18} /></span>
        <div style={{ flex: 1, minWidth: 0 }}><div style={{ ...ttl, fontSize: 16 }}>{title}</div>{sub && <div style={{ fontSize: 12.5, color: C.faint }}>{sub}</div>}</div>
        <button type="button" className="om-ib" aria-label="Fechar" onClick={onClose}><I n="x" s={18} /></button>
      </div>
      <div style={{ padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>{children}</div>
      {foot && <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 8, padding: "12px 18px", borderTop: "1px solid " + C.line, background: C.rail }}>{foot}</div>}
    </div>
  </div>;
}
function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}><span style={{ ...lab, color: C.text2, fontWeight: 600 }}>{label}</span>{children}{hint && <span style={{ fontSize: 12, color: C.faint }}>{hint}</span>}</label>;
}
function Kpi({ label, value, sub, t, icon }: { label: string; value: string; sub: string; t: Tone; icon: string }) {
  const color = t === "neutral" ? C.text : TONE[t].ink;
  return <div style={{ ...panel, minWidth: 0, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 2, height: 112, justifyContent: "center", boxShadow: stripOf(TONE[t].dot) }}>
    <span style={{ display: "flex", alignItems: "center", gap: 7, ...ttl, fontSize: 12.5 }}><span style={{ color: t === "neutral" ? C.muted : TONE[t].dot, display: "grid" }}><I n={icon} s={14} /></span>{label}</span>
    <b className="om-n" style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em", color }}>{value}</b>
    <span className="om-ell" style={{ fontSize: 12, color: C.faint }}>{sub}</span>
  </div>;
}
const sepEl = <span aria-hidden="true" style={{ width: 1, height: 12, background: C.line2, margin: "0 12px", flex: "none", display: "inline-block" }} />;
interface TabT { id: string; title: string; t: Tone; on?: boolean }
function ProjShell({ rail = 1, tabs = [], doctor = "ok", agents = 0, waiting = 0, children, overlay, say, toast, bleed, mono, initialTop = "" }: { initialTop?: TopOpen; rail?: number; tabs?: TabT[]; doctor?: "ok" | "bad" | "setup"; agents?: number; waiting?: number; children: ReactNode; overlay?: ReactNode; say: (m: string) => void; toast: string; bleed?: boolean; mono: string }) {
  const [top, setTop] = useState<TopOpen>(initialTop);
  return <div className="om" onClick={() => setTop("")} style={{ position: "relative", background: "radial-gradient(60% 35% at 85% -8%, #8b7bff26, transparent)," + C.bg, color: C.text, border: "1px solid " + C.line, borderRadius: 18, overflow: "hidden", colorScheme: "dark", fontSize: 14, lineHeight: 1.5 }}>
    <TopBar mono={mono} say={say} open={top} onOpen={(k) => { setTop(k); if (k === "bell") say("Open notifications (modal lot)"); if (k === "gear") say("Opens settings (modal lote)"); }} project="orch-demo" badge="OD" homeOn={rail === 1 && !tabs.some((t) => t.on)} tabs={tabs.map((t) => ({ id: t.id, title: t.title, dot: TONE[t.t].dot, on: t.on }))} doctor={doctor} waiting={waiting} />
    <div style={{ display: "flex", alignItems: "stretch", minHeight: 640 }}>
      <nav aria-label="Main navigation" style={{ flex: "0 0 52px", borderRight: "1px solid " + C.line, background: C.rail, display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: "14px 0" }}>
        {PRAIL.map(([ic, label, sub], i) => <span key={ic} onClick={(e) => { e.stopPropagation(); say("Vai para " + label); }} className={"om-rail-item" + (i === rail ? " om-rail-on" : "")} aria-label={label} title={label + " · " + sub} aria-current={i === rail ? "page" : undefined}
          style={{ width: 36, height: 36, borderRadius: 11, display: "grid", placeItems: "center", position: "relative", cursor: "pointer", color: i === rail ? "#fff" : C.faint, background: i === rail ? "linear-gradient(135deg," + C.violet + "," + C.violet2 + ")" : "transparent" }}><Ico n={ic} s={18} />
          {i === 1 && waiting > 0 && <span style={{ position: "absolute", top: -4, right: -4, minWidth: 16, height: 16, borderRadius: 8, background: C.you, color: C.bg, fontSize: 10, fontWeight: 700, display: "grid", placeItems: "center", padding: "0 4px" }}>{waiting}</span>}</span>)}
        <span className="om-rail-item" aria-label="New card or session" title="Novo (C ou S)" style={{ width: 36, height: 36, borderRadius: 11, display: "grid", placeItems: "center", color: C.faint, border: "1px dashed " + C.line2 }}><Ico n="plus" s={16} /></span>
        <span aria-hidden="true" style={{ width: 22, height: 1, background: C.line, margin: "4px 0" }} />
        <span className="om-rail-item" aria-label="Terminal" style={{ width: 36, height: 36, display: "grid", placeItems: "center", color: C.faint, position: "relative" }}><Ico n="term" s={18} /></span>
        <button type="button" className={"om-upd-btn" + (top === "upd" ? " om-on" : "")} data-state={top === "upd" ? "open" : "closed"} aria-label="Orchid update: version 2.13.0 available" aria-haspopup="dialog" aria-expanded={top === "upd"} onClick={(e) => { e.stopPropagation(); setTop(top === "upd" ? "" : "upd"); say("Opens the update panel (the same as home)"); }}><Ico n="update" s={20} force={top === "upd" ? "#4338ca" : undefined} /><span className="om-upd-dot" aria-hidden="true" /></button>
      </nav>
      <div style={{ flex: "1 1 0", minWidth: 0, padding: bleed ? 0 : "22px 24px 26px", display: "flex", flexDirection: "column", gap: 20 }}>{children}</div>
    </div>
    <footer style={{ display: "flex", alignItems: "center", flexWrap: "wrap", padding: "8px 20px", borderTop: "1px solid " + C.line, fontSize: 12.5, color: C.muted, background: "#0a0e1d" }}>
      <b style={{ color: C.text2, fontWeight: 600 }}>orch-demo</b>{sepEl}<span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><I n="branch" s={12} />main</span>{sepEl}<span><span className={agents ? "om-pulse" : ""} style={{ display: "inline-block", width: 7, height: 7, borderRadius: 4, background: C.agent, marginRight: 6 }} />{agents ? agents + (agents === 1 ? " agente trabalhando" : " agentes trabalhando") : "No agents running"}</span>{sepEl}<span><span style={{ display: "inline-block", width: 7, height: 7, borderRadius: 4, background: C.you, marginRight: 6 }} /><span style={{ color: C.youInk }}>{waiting}</span> {waiting === 1 ? "decision awaits you" : "decisions await you"}</span>
      <span style={{ marginLeft: "auto", fontFamily: mono, color: C.faint }}>orch 2.12.0</span>
    </footer>
    {overlay}
    <Toast text={toast} />
  </div>;
}
function useToast(): [string, (m: string) => void] {
  const [toast, setToast] = useState("");
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(""), 2200); return () => clearTimeout(t); }, [toast]);
  return [toast, setToast];
}
function Switcher<T extends string>({ options, value, onChange, note }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; note: string }) {
  const theme = useGrokTheme();
  return <><div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, marginBottom: 10 }}><Segmented<T> options={options} value={value} onChange={onChange} /></div>
    <div style={{ fontSize: 12.5, color: theme.text.tertiary, marginBottom: 10 }}>{note}</div></>;
}
const SX = TB_CSS + DS_CSS + LG_CSS + SG_CSS + FF_CSS + PC_CSS + DOC_CSS + "@container om (max-width:1000px){.om .rs-a{grid-template-columns:minmax(0,1fr)!important}}@container om (max-width:880px){.om .rs-b{grid-template-columns:minmax(0,1fr)!important}.om .rs-hide{display:none!important}.om .rs-grow{flex:1 1 0!important}.om .rs-4{grid-template-columns:repeat(2,minmax(0,1fr))!important}}.om .ox-seg{display:inline-flex;align-items:center;gap:2px;height:36px;padding:2px;border:1px solid #2e3860;border-radius:10px;background:#0b1020;flex:none}.om .ox-seg>button{height:30px;padding:0 12px;border:0;border-radius:8px;background:transparent;color:#c5cbe0;font-size:13px;font-weight:550;display:inline-flex;align-items:center;gap:7px;white-space:nowrap}.om .ox-seg>button:hover{color:#f7f8fc;background:#ffffff0a}.om .ox-seg>button.on{background:#1c2444;color:#f7f8fc;box-shadow:inset 0 0 0 1px #3a4570}.om .ox-n{font-size:11.5px;color:#b4bcd6;font-variant-numeric:tabular-nums}.om .ox-btn:disabled{filter:none}.om textarea.om-ctl{height:auto!important;min-height:84px!important;line-height:1.5!important;padding:10px 12px!important;resize:vertical;font-family:inherit}.om .ox-pop{animation:ox-in .16s ease-out}@keyframes ox-in{from{opacity:0;transform:translateY(6px) scale(.99)}to{opacity:1;transform:none}}.om .ox-row{display:grid;align-items:center;column-gap:12px;min-height:52px;padding:0 16px;border-top:1px solid #2e3860}.om .ox-row:hover{background:#ffffff06}.om .ox-th{display:grid;align-items:center;column-gap:12px;height:38px;padding:0 16px;font-size:11.5px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#b4bcd6}.om .ox-mono{font-variant-numeric:tabular-nums}.om .ox-link{border:0;background:none;padding:0;color:#c4b5fd;font-size:12.5px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:4px}.om .ox-nav>button{display:flex;align-items:center;gap:10px;width:100%;height:38px;padding:0 12px;border:0;border-radius:10px;background:transparent;color:#c5cbe0;font-size:13.5px;text-align:left}.om .ox-nav>button:hover{background:#ffffff0a;color:#f7f8fc}.om .ox-nav>button.on{background:#1c2444;color:#f7f8fc;font-weight:600;box-shadow:inset 3px 0 0 #8b7bff}@media (prefers-reduced-motion:reduce){.om .ox-pop{animation:none}}";

function ActionBar({ t, icon, msg, sub, children }: { t: Tone; icon: string; msg: string; sub?: string; children?: ReactNode }) {
  return <div style={{ ...panel, borderColor: TONE[t].bd, boxShadow: "inset 3px 0 0 " + TONE[t].dot, padding: "12px 16px", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", minHeight: 64 }}>
    <span style={{ color: TONE[t].ink, display: "grid" }}><I n={icon} s={18} /></span>
    <div style={{ flex: "1 1 260px", minWidth: 0 }}><div style={{ fontWeight: 600, color: C.text }}>{msg}</div>{sub && <div style={{ fontSize: 12.5, color: C.faint }}>{sub}</div>}</div>
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{children}</div>
  </div>;
}

function PageHead({ title, sub, eyebrow, children }: { title: string; sub?: string; eyebrow?: string; children?: ReactNode }) {
  return <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: 12 }}>
    <div style={{ flex: "1 1 300px", minWidth: 0 }}>{eyebrow && <div style={{ ...lab }}>{eyebrow}</div>}<h2 style={{ margin: 0, fontSize: 28, fontWeight: 700, letterSpacing: "-0.025em" }}>{title}</h2>{sub && <div style={{ fontSize: 13.5, color: C.muted }}>{sub}</div>}</div>
    {children}
  </div>;
}


function DiffView({ mono, file, lines }: { mono: string; file: string; lines: [string, string][] }) {
  return <div style={{ border: "1px solid " + C.line, borderRadius: 12, overflow: "hidden", background: "#0b1020" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 8, height: 38, padding: "0 12px", borderBottom: "1px solid " + C.line, fontSize: 12.5 }}><I n="file" s={14} /><span style={{ fontFamily: mono }}>{file}</span><span style={{ marginLeft: "auto", color: C.okInk, fontFamily: mono }}>+{lines.filter((l) => l[0] === "+").length}</span><span style={{ color: "#fca5a5", fontFamily: mono }}>−{lines.filter((l) => l[0] === "-").length}</span></div>
    <div style={{ fontFamily: mono, fontSize: 12.5, lineHeight: "20px", padding: "6px 0" }}>{lines.map(([k, s], i) => <div key={i} style={{ display: "grid", gridTemplateColumns: "40px 18px 1fr", background: k === "+" ? "#4ade8014" : k === "-" ? "#f8717114" : "transparent", color: k === "+" ? C.okInk : k === "-" ? "#fca5a5" : C.text2 }}><span style={{ textAlign: "right", paddingRight: 8, color: C.faint }}>{i + 41}</span><span>{k === " " ? "" : k}</span><span style={{ whiteSpace: "pre" }}>{s}</span></div>)}</div>
  </div>;
}
const DIFF: [string, string][] = [[" ", "def pagar_pix(conta, valor, qr):"], ["-", "    return gateway.enviar(qr, valor)"], ["+", "    limite = limites.diario(conta)"], ["+", "    if valor > limite.disponivel:"], ["+", "        raise LimiteExcedido(limite)"], ["+", "    return gateway.enviar(qr, valor)"], [" ", ""], [" ", "def cancelar_pix(id):"]];

function GlobalShell({ rail, children, overlay, say, toast, mono, running = 0, initialTop = "" }: { initialTop?: TopOpen; rail: "proj" | "term" | ""; children: ReactNode; overlay?: ReactNode; say: (m: string) => void; toast: string; mono: string; running?: number }) {
  const [top, setTop] = useState<TopOpen>(initialTop);
  const item = (k: "proj" | "term", ic: string, label: string) => <span onClick={(e) => { e.stopPropagation(); say("Vai para " + label); }} className={"om-rail-item" + (rail === k ? " om-rail-on" : "")} aria-label={label} title={label} style={{ width: 36, height: 36, borderRadius: 11, display: "grid", placeItems: "center", cursor: "pointer", position: "relative", color: rail === k ? "#fff" : C.faint, background: rail === k ? "linear-gradient(135deg," + C.violet + "," + C.violet2 + ")" : "transparent" }}><Ico n={ic} s={18} />{k === "term" && running > 0 && <span style={{ position: "absolute", top: -4, right: -4, minWidth: 16, height: 16, borderRadius: 8, background: C.agent, color: C.bg, fontSize: 10, fontWeight: 700, display: "grid", placeItems: "center", padding: "0 4px" }}>{running}</span>}</span>;
  return <div className="om" onClick={() => setTop("")} style={{ position: "relative", background: "radial-gradient(60% 35% at 85% -8%, #8b7bff26, transparent)," + C.bg, color: C.text, border: "1px solid " + C.line, borderRadius: 18, overflow: "hidden", colorScheme: "dark", fontSize: 14, lineHeight: 1.5 }}>
    <TopBar mono={mono} say={say} open={top} onOpen={(k) => { setTop(k); }} />
    <div style={{ display: "flex", alignItems: "stretch", minHeight: 600 }}>
      <nav aria-label="Main navigation" style={{ flex: "0 0 52px", borderRight: "1px solid " + C.line, background: C.rail, display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: "14px 0" }}>
        {item("proj", "folder", "Projects")}
        {item("term", "term", "Terminal")}
        <button type="button" className={"om-upd-btn" + (top === "upd" ? " om-on" : "")} data-state={top === "upd" ? "open" : "closed"} aria-label="Orchid update: version 2.13.0 available" aria-haspopup="dialog" aria-expanded={top === "upd"} onClick={(e) => { e.stopPropagation(); setTop(top === "upd" ? "" : "upd"); say("Opens the update panel (the same as home)"); }}><Ico n="update" s={20} force={top === "upd" ? "#4338ca" : undefined} /><span className="om-upd-dot" aria-hidden="true" /></button>
      </nav>
      <div style={{ flex: "1 1 0", minWidth: 0, display: "flex", flexDirection: "column" }}>{children}</div>
    </div>
    <footer style={{ display: "flex", alignItems: "center", padding: "8px 20px", borderTop: "1px solid " + C.line, fontSize: 12.5, color: C.muted, background: "#0a0e1d" }}>
      <b style={{ color: C.text2, fontWeight: 600 }}>Orch Studio</b>{sepEl}<span>3 projetos</span>{sepEl}<span><span className={running ? "om-pulse" : ""} style={{ display: "inline-block", width: 7, height: 7, borderRadius: 4, background: C.agent, marginRight: 6 }} />{running ? running + (running === 1 ? " terminal rodando" : " terminais rodando") : "Nenhum comando rodando"}</span>
      <span style={{ marginLeft: "auto", fontFamily: mono, color: C.faint }}>orch 2.12.0</span>
    </footer>
    {overlay}
    <Toast text={toast} />
  </div>;
}

const STAGES = ["Refinement", "Planejamento", "Prompts", "Implementation", "Qualidade", "Staging", "Production"];
type SState = "done" | "you" | "agent" | "next";
function Journey({ states, active, onPick }: { states: SState[]; active: number; onPick: (i: number) => void }) {
  const sub: Record<SState, string> = { done: "completed", you: "espera você", agent: "agente", next: "a seguir" };
  const col: Record<SState, string> = { done: C.ok, you: C.you, agent: C.agent, next: C.line2 };
  return <nav aria-label="Etapas do card" style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0,1fr))", gap: 6 }}>
    {STAGES.map((s, i) => { const st = states[i] ?? "next"; const on = i === active; return (
      <button key={s} type="button" onClick={(e) => { e.stopPropagation(); onPick(i); }} aria-current={on ? "step" : undefined}
        style={{ height: 60, borderRadius: 12, border: "1px solid " + (on ? C.line2 : C.line), background: on ? C.raised : C.panel, padding: "0 12px", display: "flex", flexDirection: "column", justifyContent: "center", gap: 3, textAlign: "left", position: "relative", overflow: "hidden", minWidth: 0 }}>
        <span style={{ position: "absolute", left: 0, right: 0, top: 0, height: 3, background: col[st] }} />
        <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600, color: st === "next" ? C.muted : C.text, minWidth: 0 }}>
          {st === "done" ? <span style={{ color: C.ok, display: "grid" }}><I n="check" s={14} /></span> : <span className={st === "agent" ? "om-pulse" : ""} style={{ width: 8, height: 8, borderRadius: 4, flex: "none", background: st === "next" ? "transparent" : col[st], border: st === "next" ? "1.5px solid " + C.line2 : "none" }} />}
          <span className="om-ell">{s}</span></span>
        <span className="om-ell" style={{ fontSize: 11.5, color: st === "you" ? C.youInk : st === "agent" ? C.agentInk : C.faint }}>{sub[st]}</span>
      </button>); })}
  </nav>;
}
type CNav = "etapas" | "live" | "review" | "files";
function CardHead({ id, type, title, nav, onNav, mono, say, size = "medium" }: { id: string; type: string; title: string; nav: CNav; onNav: (n: CNav) => void; mono: string; say: (m: string) => void; size?: string }) {
  return <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px 14px" }}>
    <div style={{ flex: "1 1 340px", minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, ...lab }}><TypeChip type={type} /><span style={{ fontFamily: mono, color: C.text2 }}>#{id}</span>·<span>Sprint 1</span>·<span>criado por Ana Dev</span>·<span title="O modelo sugeriu no refinamento">tamanho {size}</span></div>
      <h2 style={{ margin: "2px 0 0", fontSize: 26, fontWeight: 700, letterSpacing: "-0.02em" }}>{title}</h2>
    </div>
    <Btn k="ghost" icon="branch" onClick={() => say("Copia a branch card/" + id)}><span style={{ fontFamily: mono, fontSize: 12 }}>card/{id}</span><I n="copy" s={13} /></Btn>
    <Seg<CNav> label="Card engane View" value={nav} onChange={onNav} options={[{ v: "etapas", l: "Etapas", icon: "route" }, { v: "live", l: "Ao vivo", icon: "pulse" }, { v: "review", l: "Review", icon: "eye" }, { v: "files", l: "Arquivos", icon: "filecode" }]} />
  </div>;
}
type CardScn = "ref" | "plan" | "prompts" | "impl" | "qual" | "homolog" | "prod" | "devolver" | "chat" | "loading" | "erro";
const STAGE_OF: Record<string, number> = { ref: 0, plan: 1, prompts: 2, impl: 3, qual: 4, homolog: 5, prod: 6, devolver: 1, chat: 3 };
function CardMockup() {
  const theme = useGrokTheme(); const mono = theme.font.mono;
  const [scn, setScn] = useState<CardScn>("ref");
  const [toast, say] = useToast();
  const [ans, setAns] = useState(0); const [size, setSize] = useState("medium"); const [verdict, setVerdict] = useState(0); const [prompt, setPrompt] = useState(1);
  const st = STAGE_OF[scn] ?? 1;
  const isRef = scn === "ref";
  const states: SState[] = STAGES.map((_, i) => isRef ? (i === 0 ? "you" : "next") : scn === "prod" ? "done" : i < st ? "done" : i === st ? (scn === "impl" || scn === "chat" ? "agent" : "you") : "next");
  const pickStage = (i: number) => setScn((["ref", "plan", "prompts", "impl", "qual", "homolog", "prod"] as CardScn[])[i]);
  const id = isRef ? "31" : "33"; const title = isRef ? "Add two numbers" : "Pagamento por Pix";
  const waiting = scn === "impl" || scn === "chat" ? 1 : scn === "prod" ? 0 : 2;
  let body: ReactNode = null;
  if (scn === "ref") body = <>
    <div className="rs-b" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 320px", gap: 16, alignItems: "stretch" }}>
      <Panel title="Doubts of refinement" icon="help" sub="O agente leu o card e o contexto do projeto" right={<Pill t="you">0 de 2 respondidas</Pill>}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}><span style={{ height: 4, borderRadius: 2, background: C.you }} /><span style={{ height: 4, borderRadius: 2, background: C.line2 }} /></div>
        <div style={{ ...lab }}>Doubt 1 of 2</div>
        <div style={{ fontSize: 18, fontWeight: 650, lineHeight: 1.35 }}>Does pecadores accept negative numbers?</div>
        <div style={{ fontSize: 13, color: C.muted }}>The request speaks in “two numbers”, but it does not say if negative values enter. That changes the criteria and the tests.</div>
        {["Yes: any number, negative or positive", "No: only numbers greater than or equal to zero", "Outra resposta"].map((o, i) => <button key={o} type="button" onClick={(e) => { e.stopPropagation(); setAns(i); }} style={{ height: 52, display: "flex", alignItems: "center", gap: 12, padding: "0 14px", borderRadius: 12, border: "1px solid " + (ans === i ? C.you : C.line2), background: ans === i ? "#f5a52410" : C.rail, textAlign: "left" }}>
          <span style={{ width: 22, height: 22, borderRadius: 6, display: "grid", placeItems: "center", fontSize: 12, fontFamily: mono, border: "1px solid " + C.line2, color: C.muted, flex: "none" }}>{i + 1}</span>
          <span style={{ flex: 1, fontSize: 13.5 }}>{o}</span>{i === 0 && <Pill t="violet" noDot>sugerida</Pill>}</button>)}
        {ans === 2 && <textarea className="om-ctl" placeholder="Escreva a resposta como explicaria para o time" />}
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: "auto", paddingTop: 4, flexWrap: "wrap" }}>
          <span style={{ fontSize: 12, color: C.faint, marginRight: "auto" }}>1–9 escolhe · Enter responde · ← → navega</span>
          <Btn k="outline" disabled>Voltar</Btn><Btn k="you" iconRight="arrow" onClick={() => say("Save the answer and open the question 2")}>Responder e seguir</Btn>
        </div>
      </Panel>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <Panel title="Tamanho" icon="layers" sub="Define quanto documento o card gera">
          <Seg<string> label="Tamanho" value={size} onChange={setSize} options={[{ v: "small", l: "small" }, { v: "medium", l: "medium" }, { v: "large", l: "large" }]} />
          <span style={{ fontSize: 12, color: C.faint }}>Sugerido pelo agente specify: medium. Você confirma ao aprovar.</span>
        </Panel>
        <Panel title="spec.md" icon="file" sub="rascunho · 312 palavras" right={<Pill t="neutral">rascunho</Pill>}>
          <div style={{ fontSize: 13, color: C.muted }}>Add two numbers informed by the user and show the result with two decimal places.</div>
          <div style={{ display: "flex", gap: 8 }}><Btn k="outline" icon="eye" onClick={() => say("Abre o leitor do spec.md")}>Ler documento</Btn><Btn k="ghost" icon="ext" title="Abrir no editor" onClick={() => say("Abre no editor")} /></div>
        </Panel>
      </div>
    </div>
    <ActionBar t="you" icon="help" msg="Answer 2 questions before approving" sub="Cada resposta muda o escopo ou o tamanho; depois você confere o resumo e aprova."><Btn k="outline" icon="undo" onClick={() => setScn("devolver")}>Devolver</Btn><Btn k="you" icon="check" disabled>Aprovar</Btn></ActionBar>
  </>;
  if (scn === "plan" || scn === "devolver") body = <>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 16 }}>
      {[["Technical analysis", "plan", "640", "It's like, \"What's going on? DEFINISION: the limit in the service [S.].", "ok", "aprovado"], ["Test plan", "test-design", "410", "A TEST by criterion: TEST-1 (unit) limit rule; TEST-2 (integration) API blocks.", "you", "espera você"], ["Development plan", "tasks", "520", "3 tasks do tamanho de um commit, com dependências, flag pix_pagamento e rollback.", "you", "espera você"]].map(([t, sk, w, d, tone, pl]) => (
        <Panel key={t} title={t} icon="file" sub={"escrito pelo agente " + sk + " · " + w + " palavras"} style={{ height: 230 }}>
          <div style={{ fontSize: 13, color: C.muted, flex: 1 }}>{d}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}><Pill t={tone as Tone}>{pl}</Pill><span style={{ flex: 1 }} /><Btn k="outline" icon="eye" onClick={() => say("Abre " + t)}>Ler</Btn></div>
        </Panel>))}
    </div>
    <Panel title="Coverage of criteria" icon="target" sub="Each criterion needs a task that builds it and a test that proves it." right={<Pill t="you">1 lacuna</Pill>} pad={0}>
      <div className="ox-th" style={{ gridTemplateColumns: "120px minmax(0,1fr) 150px 150px 130px" }}><span>Criteria</span><span>O que garante</span><span>Tasks</span><span>Testes</span><span>Situation</span></div>
      {[["CRITERION-1", "Given limit, when it exceeds, then it blocks ecocardiograma.", "TASK-1", "TEST-1, TEST-2", "ok"], ["CRITERION-2", "QR data expired, when you pay, then financeirose refuses.", "TASK-3", "sem teste", "you"]].map(([c, g, t, ts, tone]) => (
        <div key={c} className="ox-row" style={{ gridTemplateColumns: "120px minmax(0,1fr) 150px 150px 130px" }}><span style={{ fontFamily: mono, fontSize: 12.5 }}>{c}</span><span className="om-ell" style={{ fontSize: 13 }}>{g}</span><span style={{ fontFamily: mono, fontSize: 12.5 }}>{t}</span><span style={{ fontFamily: mono, fontSize: 12.5, color: tone === "you" ? C.youInk : C.text2 }}>{ts}</span><span><Pill t={tone as Tone}>{tone === "ok" ? "completa" : "lacuna"}</Pill></span></div>))}
    </Panel>
    <ActionBar t="you" icon="checks" msg="Confira os dois planos e aprove" sub="Ao aprovar, os agentes seguem para os prompts (muda em Settings › Fluxo)."><Btn k="outline" icon="undo" onClick={() => setScn("devolver")}>Devolver</Btn><Btn k="you" icon="check" onClick={() => say("Aprova os 2 documentos")}>Aprovar 2</Btn></ActionBar>
  </>;
  if (scn === "prompts") { const P = [["TASK-1", "Validate limit in service", "ok", "aprovado"], ["TASK-2", "Gerar QR Code Pix", "you", "espera você"], ["TASK-3", "Expirar QR depois de 30 min", "neutral", "rascunho"]]; const cur = P[prompt]; body = <>
    <div className="rs-b" style={{ display: "grid", gridTemplateColumns: "300px minmax(0,1fr)", gap: 16 }}>
      <Panel title="Prompts" icon="list" sub="Um por task do plano" pad={8}>
        {P.map(([k, t, tone, pl], i) => <button key={k} type="button" onClick={(e) => { e.stopPropagation(); setPrompt(i); }} style={{ height: 60, display: "grid", gridTemplateColumns: "1fr auto", alignItems: "center", gap: 8, padding: "0 10px", borderRadius: 10, border: 0, textAlign: "left", background: i === prompt ? C.raised : "transparent", boxShadow: i === prompt ? "inset 3px 0 0 " + C.violet : "none" }}>
          <span style={{ minWidth: 0 }}><span style={{ display: "block", fontFamily: mono, fontSize: 12, color: C.faint }}>{k}</span><span className="om-ell" style={{ display: "block", fontSize: 13.5, fontWeight: 600 }}>{t}</span></span><Pill t={tone as Tone}>{pl}</Pill></button>)}
      </Panel>
      <Panel title={cur[0] + " · " + cur[1]} icon="sparkle" sub="Self-contained prompt: minimum context, passing tests and ready-to-go criteria" right={<Pill t={cur[2] as Tone}>{cur[3]}</Pill>}>
        {[["Contexto", "Payment by Pix already validates the limit (TASK-1). Generate QR Code in BR format Code from value and key, in src/pix/qrcode.py."], ["Testes que precisam passar", "TEST-3 (unit) payload BR Code with valid CRC16 \u00b7 TEST-4 (integration) GET /pix/qr returns PNG image."], ["Pronto quando", "Os dois testes passam, nenhum arquivo fora de src/pix/ muda e o lint fica limpo."]].map(([h, t]) => <div key={h} style={{ display: "grid", gridTemplateColumns: "180px 1fr", gap: 12, padding: "10px 0", borderTop: "1px solid " + C.line }}><b style={{ fontSize: 13, color: C.text2 }}>{h}</b><span style={{ fontSize: 13, color: C.muted }}>{t}</span></div>)}
      </Panel>
    </div>
    <ActionBar t="you" icon="sparkle" msg="1 prompt awaits your approval" sub="Card medium: cada task roda a partir do prompt aprovado."><Btn k="outline" icon="undo" onClick={() => setScn("devolver")}>Devolver</Btn><Btn k="you" icon="check" onClick={() => say("Aprova o prompt TASK-2")}>Aprovar</Btn></ActionBar>
  </>; }
  if (scn === "impl" || scn === "chat") body = <>
    <div style={{ ...panel, borderColor: "#60a5fa50", padding: "12px 16px", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", minHeight: 64 }}>
      <span className="om-pulse" style={{ width: 10, height: 10, borderRadius: 5, background: C.agent }} />
      <div style={{ flex: "1 1 260px", minWidth: 0 }}><div style={{ fontWeight: 600 }}>Agente trabalhando agora</div><div style={{ fontSize: 12.5, color: C.faint }}>implementation · TASKlandesa Generate QR Code Pix · Sonnet · 2 min · 14 actions</div></div>
      <Btn k="outline" icon="pulse" onClick={() => say("Abre /c/33/live")}>Ver ao vivo</Btn><Btn k="danger" icon="stop" onClick={() => say("Para o agente")}>Parar</Btn>
    </div>
    <div className="rs-b" style={{ display: "grid", gridTemplateColumns: "minmax(0,0.9fr) minmax(0,1.1fr)", gap: 16 }}>
      <Panel title="Tasks" icon="checks" sub="1 de 3 commitada" pad={0}>
        {[["TASK-1", "Validate limit in service", "you", "esperando o seu commit"], ["TASK-2", "Gerar QR Code Pix", "agent", "agente trabalhando"], ["TASK-3", "Expirar QR depois de 30 min", "neutral", "na fila"]].map(([k, t, tone, s]) => <div key={k} className="ox-row" style={{ gridTemplateColumns: "64px minmax(0,1fr) auto" }}><span style={{ fontFamily: mono, fontSize: 12, color: C.faint }}>{k}</span><span className="om-ell" style={{ fontWeight: 600, fontSize: 13.5 }}>{t}</span><Pill t={tone as Tone} pulse={tone === "agent"}>{s}</Pill></div>)}
      </Panel>
      <Panel title="TASK-1 pronta, esperando o seu commit" icon="commit" sub="2 arquivos · nada entra no git sem você" style={{ borderColor: "#f5a52455" }}>
        {[["src/pix/limite.py", "+24", "−3"], ["tests/test_limite.py", "+41", "−0"]].map(([f, a, d]) => <div key={f} style={{ display: "grid", gridTemplateColumns: "18px 1fr 44px 36px", alignItems: "center", gap: 8, height: 30, fontSize: 12.5 }}><I n="file" s={14} /><span style={{ fontFamily: mono }}>{f}</span><span style={{ color: C.okInk, fontFamily: mono, textAlign: "right" }}>{a}</span><span style={{ color: "#fca5a5", fontFamily: mono, textAlign: "right" }}>{d}</span></div>)}
        <Field label="Mensagem do commit"><input className="om-ctl" defaultValue="#33 TASK-1: Validate limit in service" /></Field>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}><Btn k="outline" icon="chat" onClick={() => setScn("chat")}>Pedir ajuste</Btn><Btn k="you" icon="commit" onClick={() => say("Commita em card/33")}>Commitar</Btn></div>
      </Panel>
    </div>
    <ActionBar t="you" icon="commit" msg="Read the TASK-1 diff: commit, or ask the agent for an adjustment before." sub="O agente segue na TASK-2 enquanto isso." />
  </>;
  if (scn === "qual") body = <>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 12 }}>
      <Kpi label="Achados abertos" value="0" sub="3 de 3 resolvidos no code review" t="bad" icon="bug" />
      <Kpi label="Testes" value="2 de 2" sub="unit e integration passando" t="ok" icon="testtube" />
      <Kpi label="Rastreio" value="1 de 1" sub="criteria with approved test" t="ok" icon="target" />
      <Kpi label="Custo de IA" value={usd(0.11)} sub="0% de retrabalho" t="neutral" icon="coin" />
    </div>
    <Panel title="Verdict" icon="scale" sub="O motor propôs; você escolhe. Vai para o signoff.">
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 10 }}>
        {[["Aprovado", "Tudo provado, sem ressalvas", "ok"], ["Aprovado com ressalvas", "Fica registrado o que foi aceito", "you"], ["Reprovado", "Volta para o build com o que falta", "bad"]].map(([t, d, tone], i) => <button key={t} type="button" onClick={(e) => { e.stopPropagation(); setVerdict(i); }} style={{ height: 92, borderRadius: 12, padding: "0 14px", textAlign: "left", border: "1px solid " + (verdict === i ? TONE[tone as Tone].dot : C.line2), background: verdict === i ? TONE[tone as Tone].bg : C.rail, display: "flex", flexDirection: "column", justifyContent: "center", gap: 4 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 650 }}><span style={{ width: 16, height: 16, borderRadius: 8, border: "1.5px solid " + (verdict === i ? TONE[tone as Tone].dot : C.line2), display: "grid", placeItems: "center" }}>{verdict === i && <span style={{ width: 8, height: 8, borderRadius: 4, background: TONE[tone as Tone].dot }} />}</span>{t}</span>
          <span style={{ fontSize: 12.5, color: C.muted }}>{d}</span>{i === 0 && <span style={{ fontSize: 11.5, color: C.text2, fontWeight: 600 }}>proposto pelo motor</span>}</button>)}
      </div>
      <Field label="Por quê (vai para o signoff)" hint="Optional in Approved; mandatory in the other two."><textarea className="om-ctl" placeholder="Motivo do veredito" /></Field>
    </Panel>
    <ActionBar t="you" icon="scale" msg="O code review terminou; registre o veredito" sub="The verdict is your decision on the card going for approval."><Btn k="outline" icon="bug" onClick={() => say("Abre o code review")}>Ver o code review</Btn><Btn k="you" icon="check" onClick={() => say("Registra o veredito")}>Registrar veredito</Btn></ActionBar>
  </>;
  if (scn === "homolog") body = <>
    <div className="rs-b" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 16 }}>
      <Panel title="Published under approval" icon="rocket" right={<Pill t="ok">publicado</Pill>}>
        {[["Version", "v1.3.0-rc.1"], ["Quando", "hoje, 14:32"], ["Por", "Ana Dev"], ["Flag", "pix_pagamento ligada"], ["Pipeline", "ci/orch-demo #212"]].map(([k, v]) => <div key={k} style={{ display: "grid", gridTemplateColumns: "110px 1fr", height: 32, alignItems: "center", borderTop: "1px solid " + C.line, fontSize: 13 }}><span style={{ color: C.faint }}>{k}</span><span style={{ fontFamily: k === "Version" || k === "Pipeline" ? mono : undefined }}>{v}</span></div>)}
        <button type="button" className="ox-link" onClick={(e) => { e.stopPropagation(); say("Opens the new version form"); }}>Did you post it again? New version<I n="chev" s={13} /></button>
      </Panel>
      <Panel title="O que validar" icon="checks" sub="Do plano de testes, os casos manuais">
        {["Generate QR Code in the approval app", "Pagar com um banco de teste e ver o saldo", "Tentar pagar acima do limite e ver a recusa"].map((t) => <div key={t} style={{ display: "flex", alignItems: "center", gap: 10, height: 36, borderTop: "1px solid " + C.line, fontSize: 13 }}><span style={{ width: 16, height: 16, borderRadius: 5, border: "1.5px solid " + C.line2 }} />{t}</div>)}
      </Panel>
    </div>
    <ActionBar t="you" icon="rocket" msg="Validate in approval" sub="After validation, the card goes to production."><Btn k="outline" icon="undo" onClick={() => setScn("devolver")}>Devolver com motivo</Btn><Btn k="you" icon="check" onClick={() => say("Validate approval")}>Validate staging</Btn></ActionBar>
  </>;
  if (scn === "prod") body = <>
    <div style={{ ...panel, borderColor: "#4ade8048", padding: 20, display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
      <span style={{ width: 44, height: 44, borderRadius: 13, display: "grid", placeItems: "center", background: "#4ade8018", border: "1px solid #4ade8048", color: C.okInk }}><I n="check" s={22} /></span>
      <div style={{ flex: "1 1 260px" }}><div style={{ ...ttl, fontSize: 17 }}>Card in production and closed</div><div style={{ fontSize: 13, color: C.muted }}>v1.3.0 in production today, 16:05, by Ana Dev. Rollback: Disconnect flag pix payment.</div></div>
      <Btn k="outline" icon="eye" onClick={() => say("Open revision")}>View revision</Btn>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 12 }}>
      <Kpi label="Lead time" value="2 h 10" sub="do card criado à entrega" t="neutral" icon="clock" />
      <Kpi label="Testes" value="2 de 2" sub="passing into production" t="ok" icon="testtube" />
      <Kpi label="Retrabalho" value="0%" sub="certo de primeira" t="neutral" icon="refresh" />
      <Kpi label="Custo de IA" value={usd(0.11)} sub="15 atividades" t="neutral" icon="coin" />
    </div>
  </>;
  const loading = scn === "loading";
  return <div>
    <style>{CSS + PJ_CSS + SX}</style>
    <Switcher<CardScn> note="Click on the journey steps as well. Card 31 (refining) and 33 (Pix) come from the orchid bank; documents texts are illustrative."
      value={scn} onChange={setScn} options={[{ value: "ref", label: "Refinement" }, { value: "plan", label: "Planejamento" }, { value: "prompts", label: "Prompts" }, { value: "impl", label: "Implementation" }, { value: "qual", label: "Qualidade" }, { value: "homolog", label: "Staging" }, { value: "prod", label: "Production" }, { value: "devolver", label: "Devolver" }, { value: "chat", label: "Pedir ajuste" }, { value: "loading", label: "Carregando" }, { value: "erro", label: "Erro" }]} />
    <ProjShell rail={1} mono={mono} say={say} toast={toast} waiting={waiting} agents={scn === "impl" || scn === "chat" ? 1 : 0} tabs={[{ id: id, title: title, t: scn === "impl" || scn === "chat" ? "agent" : scn === "prod" ? "ok" : "you", on: true }]}
      overlay={<>
        {scn === "devolver" && <Dialog title="Devolver com motivo" sub="O agente refaz a etapa lendo o seu motivo" icon="undo" iconTone="neutral" onClose={() => setScn("plan")} foot={<><Btn k="outline" onClick={() => setScn("plan")}>Cancelar</Btn><Btn k="you" icon="undo" onClick={() => { setScn("plan"); say("Devolve o plano de testes"); }}>Devolver</Btn></>}>
          <Field label="O que volta"><select className="om-ctl" defaultValue="t"><option value="t">Test plan</option><option value="d">Development plan</option><option value="a">Technical analysis</option></select></Field>
          <Field label="Motivo" hint="Use os IDs quando ajudar."><textarea className="om-ctl" defaultValue="CRITERION-2 has no test: the case of expired QR is missing." /></Field>
        </Dialog>}
        {scn === "chat" && <div onClick={(e) => e.stopPropagation()} className="ox-pop" style={{ position: "absolute", top: 61, right: 0, bottom: 37, width: 380, background: C.panel2, borderLeft: "1px solid " + C.line2, boxShadow: "-20px 0 50px -20px #000", display: "flex", flexDirection: "column", zIndex: 30 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, height: 56, padding: "0 16px", borderBottom: "1px solid " + C.line }}><I n="chat" s={16} /><div style={{ flex: 1 }}><div style={{ ...ttl, fontSize: 14 }}>Conversa com o agente</div><div style={{ fontSize: 12, color: C.faint }}>card 33 · TASK-1</div></div><button type="button" className="om-ib" aria-label="Fechar" onClick={() => setScn("impl")}><I n="x" s={16} /></button></div>
          <div style={{ flex: 1, padding: 16, display: "flex", flexDirection: "column", gap: 12, overflow: "auto" }}>
            <div style={{ alignSelf: "flex-end", maxWidth: "85%", background: C.raised, border: "1px solid " + C.line2, borderRadius: "12px 12px 4px 12px", padding: "8px 12px", fontSize: 13 }}>Extract limit check for a method and rename<span style={{ fontFamily: mono, color: C.text2 }}>@limite.py</span> para limites.py</div>
            <div style={{ maxWidth: "90%", fontSize: 13, color: C.text2 }}><span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: C.agentInk, marginBottom: 4 }}><span className="om-pulse" style={{ width: 7, height: 7, borderRadius: 4, background: C.agent }} />The agent's working.</span>Movi a regra para <span style={{ fontFamily: mono }}>verificar_limite()</span> e atualizei os imports. Rodando os testes…</div>
          </div>
          <div style={{ padding: 12, borderTop: "1px solid " + C.line, display: "flex", flexDirection: "column", gap: 8 }}>
            <textarea className="om-ctl" placeholder="Escreva o pedido (⌘↵ envia)" style={{ minHeight: 64 }} />
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ fontSize: 12, color: C.faint, marginRight: "auto" }}>O agente nunca commita.</span><Btn k="danger" icon="stop">Parar</Btn><Btn k="primary" icon="send">Enviar</Btn></div>
          </div>
        </div>}
      </>}>
      {scn === "erro" ? <><ErrBox title="Can't open card 33" text="The orchid serves not answered desossa. The other cards are still desossa at Home." onRetry={() => setScn("plan")} /><Empty icon="card" title="Cardnamorada not found?" text="Se o card foi apagado ou a pasta specs/33 saiu do projeto, ele some do quadro."><Btn k="outline" icon="home" onClick={() => say("Vai para o Home")}>Voltar ao Home</Btn></Empty></> : loading ? <>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}><Skel h={14} w={260} /><Skel h={30} w={340} /></div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 6 }}>{STAGES.map((s) => <Skel key={s} h={60} r={12} />)}</div>
        <div className="rs-b" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 320px", gap: 16 }}><Skel h={320} r={16} /><Skel h={320} r={16} /></div>
      </> : <>
        <CardHead id={id} type={isRef ? "feature" : "feature"} title={title} nav="etapas" onNav={(n) => say(n === "etapas" ? "It's already in the stages" : "Abre a aba " + n + " (telas abaixo)")} mono={mono} say={say} size={isRef ? "a definir" : "medium"} />
        <Journey states={states} active={isRef ? 0 : st} onPick={pickStage} />
        {body}
      </>}
    </ProjShell>
  </div>;
}
type RvScn = "geral" | "guiada" | "testes" | "rastreio" | "tempo" | "custos" | "vazio" | "loading" | "erro";
function ReviewMockup() {
  const theme = useGrokTheme(); const mono = theme.font.mono;
  const [scn, setScn] = useState<RvScn>("geral");
  const [toast, say] = useToast();
  const [done, setDone] = useState(false);
  const sec = (["geral", "guiada", "testes", "rastreio", "tempo", "custos"] as RvScn[]).includes(scn) ? scn : "geral";
  const NAV: { v: RvScn; l: string; icon: string; n?: string }[] = [{ v: "geral", l: "Overview", icon: "grid" }, { v: "guiada", l: "Guided Review", icon: "layers", n: "0/3" }, { v: "testes", l: "Testes", icon: "testtube", n: "2" }, { v: "rastreio", l: "Rastreio", icon: "route" }, { v: "tempo", l: "Linha do tempo", icon: "history" }, { v: "custos", l: "Custos", icon: "coin" }];
  let body: ReactNode = null;
  if (sec === "geral") body = <>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 12 }}>
      <Kpi label="Arquivos" value="4" sub="1 fora do plano" t="neutral" icon="file" />
      <Kpi label="Test criteria" value="1 de 2" sub="CRITERION-2 sem teste" t="ok" icon="target" />
      <Kpi label="Testes" value="2 de 2" sub="passando" t="ok" icon="testtube" />
      <Kpi label="Achados abertos" value="0" sub="3 resolvidos" t="bad" icon="bug" />
      <Kpi label="Lead time" value="2 h 10" sub="15 min de espera por você" t="neutral" icon="clock" />
      <Kpi label="Custo de IA" value={usd(0.11)} sub="0% retrabalho" t="neutral" icon="coin" />
    </div>
    <Panel title="Needs your attention" icon="hand" style={{ borderColor: "#f5a52455" }} pad={0}>
      {[["CRITERION-2 sem teste que o prove", "See TASK-3 Guided Review", "guiada"], ["src/pix/config.py mudou fora do plano", "Confira se devia mudar ou se algo escapou do plano", "guiada"]].map(([t, d, go]) => <div key={t} className="ox-row" style={{ gridTemplateColumns: "10px minmax(0,1fr) auto" }}><span style={{ width: 8, height: 8, borderRadius: 4, background: C.you }} /><span style={{ minWidth: 0 }}><b style={{ fontSize: 13.5, fontWeight: 600 }}>{t}</b><span className="om-ell" style={{ display: "block", fontSize: 12, color: C.faint }}>{d}</span></span><Btn k="outline" iconRight="chev" onClick={() => setScn(go as RvScn)}>Ver</Btn></div>)}
    </Panel>
  </>;
  if (sec === "guiada") body = <div className="rs-a" style={{ display: "grid", gridTemplateColumns: "250px minmax(0,1fr)", gap: 16 }}>
    <Panel title="Camadas" icon="layers" sub={(done ? 1 : 0) + " de 3 revisadas"} pad={8}>
      {[["TASK-1", "Validate limit in service", done], ["TASK-2", "Gerar QR Code Pix", false], ["TASK-3", "Expirar QR depois de 30 min", false], ["", "Fora do plano · 1 arquivo", false]].map(([k, t, ok], i) => <div key={i} style={{ height: 52, display: "grid", gridTemplateColumns: "22px 1fr", alignItems: "center", gap: 8, padding: "0 8px", borderRadius: 10, background: i === 0 ? C.raised : "transparent", boxShadow: i === 0 ? "inset 3px 0 0 " + C.violet : "none" }}>
        <span style={{ color: ok ? C.ok : i === 3 ? C.you : C.faint, display: "grid" }}>{ok ? <I n="check" s={16} /> : <span style={{ width: 14, height: 14, borderRadius: 7, border: "1.5px solid currentColor" }} />}</span>
        <span style={{ minWidth: 0 }}>{k && <span style={{ display: "block", fontFamily: mono, fontSize: 11.5, color: C.faint }}>{k as string}</span>}<span className="om-ell" style={{ display: "block", fontSize: 13, fontWeight: 600, color: i === 3 ? C.youInk : C.text }}>{t as string}</span></span></div>)}
    </Panel>
    <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 10 }}>
        {[["O que prova", "CRITERION-1 · bloqueia acima do limite"], ["Como foi feita", "1 execution \u00b7 0 corrections requested"], ["Testes", "TEST-1, TEST-2 passando"]].map(([h, t]) => <div key={h} style={{ ...panel, borderRadius: 12, padding: "10px 12px", height: 66 }}><div style={{ ...lab }}>{h}</div><div className="om-ell" style={{ fontSize: 13, fontWeight: 600 }}>{t}</div></div>)}
      </div>
      <DiffView mono={mono} file="src/pix/limite.py" lines={DIFF} />
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ fontSize: 12, color: C.faint, marginRight: "auto" }}>Just so you know where you left off, you don't approve of anything. J/K layer change.</span><Btn k="outline" icon={done ? "x" : "check"} onClick={() => setDone(!done)}>{done ? "Desmarcar" : "Marcar como revisada"}</Btn><Btn k="outline" iconRight="chev" onClick={() => say("Next layer")}>Next</Btn></div>
    </div>
  </div>;
  if (sec === "testes") body = <Panel title="Tests by criterion" icon="testtube" sub="2 tests \u00b7 last execution today, 18:22" pad={0}>
    <div className="ox-th" style={{ gridTemplateColumns: "120px 90px 110px minmax(0,1fr) 120px" }}><span>Teste</span><span>Procurando Level</span><span>Criteria</span><span>Scene</span><span>Resultado</span></div>
    {[["TEST-1", "unit", "CRITERION-1", "regra do limite", "ok"], ["TEST-2", "integration", "CRITERION-1", "API bloqueia acima do limite", "ok"], ["—", "—", "CRITERION-2", "No test proves this criterion", "you"]].map(([a, b, c, d, t]) => <div key={a + c} className="ox-row" style={{ gridTemplateColumns: "120px 90px 110px minmax(0,1fr) 120px" }}><span style={{ fontFamily: mono, fontSize: 12.5 }}>{a}</span><span style={{ fontSize: 12.5, color: C.muted }}>{b}</span><span style={{ fontFamily: mono, fontSize: 12.5 }}>{c}</span><span className="om-ell" style={{ fontSize: 13, color: t === "you" ? C.youInk : C.text }}>{d}</span><span><Pill t={t as Tone}>{t === "ok" ? "passou" : "sem teste"}</Pill></span></div>)}
  </Panel>;
  if (sec === "rastreio") { const node = (id: string, t: string, tone: Tone) => <span style={{ ...panel, borderRadius: 10, boxShadow: stripOf(TONE[tone].dot), padding: "8px 12px", minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}><span style={{ fontFamily: mono, fontSize: 11.5, color: C.faint }}>{id}</span><span className="om-ell" style={{ fontSize: 13, fontWeight: 600 }}>{t}</span></span>;
    const arrow = <span aria-hidden="true" style={{ display: "grid", placeItems: "center", color: C.faint }}><I n="arrow" s={16} /></span>;
    body = <Panel title="Grafo de rastreio" icon="route" sub="Criterion \u2192 task \u2192 test. Pass the mouse to see the current; click to open." pad={12}>
      <div className="ox-th" style={{ gridTemplateColumns: "minmax(0,1fr) 24px minmax(0,1fr) 24px minmax(0,1fr)", borderRadius: 8 }}><span>Criteria</span><span /><span>Task</span><span /><span>Teste</span></div>
      {([["CRITERION-1", "Bloqueia acima do limite", "ok", "TASK-1", "Validate limit in service", "ok", "TEST-1 · TEST-2", "unit e integration passando", "ok"], ["CRITERION-1", "Bloqueia acima do limite", "ok", "TASK-2", "Gerar QR Code Pix", "ok", "TEST-2", "integration passando", "ok"], ["CRITERION-2", "QR expira em 30 min", "you", "TASK-3", "Expirar QR depois de 30 min", "ok", "Sem teste", "no test proves this criterion", "you"]] as string[][]).map((r, i) => <div key={i} role="button" tabIndex={0} onClick={() => say("Abre " + r[3] + "in the guided review")} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 24px minmax(0,1fr) 24px minmax(0,1fr)", alignItems: "center", gap: 0, cursor: "pointer" }}>{node(r[0], r[1], r[2] as Tone)}{arrow}{node(r[3], r[4], r[5] as Tone)}{arrow}{node(r[6], r[7], r[8] as Tone)}</div>)}
    </Panel>; }
  if (sec === "tempo") body = <Panel title="Linha do tempo" icon="history" sub="Quem fez o quê, do card criado à entrega">
    {[["18:22", "Ana Dev registrou o veredito", "Aprovado", "ok"], ["18:21", "Agente review terminou o code review", "3 achados, 3 resolvidos", "neutral"], ["18:14", "Ana Dev commitou TASK-1", "b689c54", "neutral"], ["18:02", "Ana Dev aprovou o planejamento", "3 documentos", "ok"], ["17:48", "Ana Dev answered 2 questions", "Questions answered", "neutral"], ["17:40", "Card criado", "por Ana Dev, na Sprint 1", "neutral"]].map(([h, t, d, tone], i) => <div key={i} style={{ display: "grid", gridTemplateColumns: "52px 20px minmax(0,1fr)", alignItems: "start", gap: 10, minHeight: 50 }}>
      <span style={{ fontFamily: mono, fontSize: 12, color: C.faint, paddingTop: 2 }}>{h}</span>
      <span style={{ display: "flex", flexDirection: "column", alignItems: "center", height: "100%" }}><span style={{ width: 10, height: 10, borderRadius: 5, marginTop: 5, background: TONE[tone as Tone].dot }} />{i < 5 && <span style={{ flex: 1, width: 1, background: C.line2, marginTop: 4 }} />}</span>
      <span><b style={{ fontSize: 13.5, fontWeight: 600 }}>{t}</b><span style={{ display: "block", fontSize: 12.5, color: C.faint }}>{d}</span></span></div>)}
  </Panel>;
  if (sec === "custos") { const rows: [string, number, number][] = [["Refinement", 0.01, 0], ["Planejamento", 0.03, 0], ["Implementation", 0.04, 0], ["Code review and tests", 0.03, 0]]; const max = 0.04; body = <div className="rs-b" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 16 }}>
    <Panel title="Por fase" icon="coin" sub="Primeira passada e retrabalho">
      {rows.map(([n, v, rw]) => <div key={n} style={{ display: "grid", gridTemplateColumns: "150px minmax(0,1fr) 70px", alignItems: "center", gap: 10, height: 28 }}><span style={{ fontSize: 13 }}>{n}</span><span style={{ height: 10, borderRadius: 5, background: C.rail, overflow: "hidden", display: "flex" }}><span style={{ width: (v / max) * 100 + "%", background: C.violet }} /><span style={{ width: (rw / max) * 100 + "%", background: C.you }} /></span><span className="om-n" style={{ textAlign: "right", fontSize: 12.5 }}>{usd(v)}</span></div>)}
      <div style={{ display: "flex", gap: 14, fontSize: 12, color: C.faint }}><span><span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: C.violet, marginRight: 6 }} />primeira passada</span><span><span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: C.you, marginRight: 6 }} />retrabalho</span></div>
    </Panel>
    <Panel title="Por modelo" icon="sparkle" sub="In Pro and Max plans is estimate at API price">
      {[["Sonnet", 0.08, "11 atividades"], ["Opus", 0.02, "1 atividade"], ["Haiku", 0.01, "3 atividades"]].map(([n, v, d]) => <div key={n as string} style={{ display: "grid", gridTemplateColumns: "90px minmax(0,1fr) 110px 70px", alignItems: "center", gap: 10, height: 28 }}><span style={{ fontSize: 13 }}>{n}</span><span style={{ height: 10, borderRadius: 5, background: C.rail, overflow: "hidden" }}><span style={{ display: "block", height: "100%", width: ((v as number) / 0.08) * 100 + "%", background: C.violet }} /></span><span style={{ fontSize: 12, color: C.faint }}>{d}</span><span className="om-n" style={{ textAlign: "right", fontSize: 12.5 }}>{usd(v as number)}</span></div>)}
    </Panel>
  </div>; }
  return <div>
    <style>{CSS + PJ_CSS + SX}</style>
    <Switcher<RvScn> note="Also click on the sections on the left. Tests, criteria, b689c54 commit and cost come from the orchid-demo bank; the rest is illustrative." value={scn} onChange={setScn}
      options={[{ value: "geral", label: "Overview" }, { value: "guiada", label: "Guided Review" }, { value: "testes", label: "Testes" }, { value: "rastreio", label: "Rastreio" }, { value: "tempo", label: "Linha do tempo" }, { value: "custos", label: "Custos" }, { value: "vazio", label: "Nada para revisar" }, { value: "loading", label: "Carregando" }, { value: "erro", label: "Erro" }]} />
    <ProjShell rail={1} mono={mono} say={say} toast={toast} waiting={2} tabs={[{ id: "33", title: "Pagamento por Pix", t: "you", on: true }]}>
      {scn === "erro" ? <ErrBox title="Couldn't put together the review." text="The card diff could not be read. Check if branch card/33 still exists." onRetry={() => setScn("geral")} /> : <>
        <CardHead id="33" type="feature" title="Pagamento por Pix" nav="review" onNav={(n) => say("Abre a aba " + n)} mono={mono} say={say} />
        {scn === "vazio" ? <Empty icon="eye" title="Nada para revisar ainda" text="The guided review begins when the implementation changes files: each task becomes a layer, with diff, tests and its findings."><Btn k="outline" icon="route" onClick={() => say("Vai para as etapas")}>Ver as etapas</Btn></Empty>
        : scn === "loading" ? <div className="rs-b" style={{ display: "grid", gridTemplateColumns: "210px minmax(0,1fr)", gap: 16 }}><Skel h={260} r={16} /><div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12 }}>{[1, 2, 3, 4, 5, 6].map((k) => <Skel key={k} h={98} r={16} />)}</div></div>
        : <div className="rs-b" style={{ display: "grid", gridTemplateColumns: "210px minmax(0,1fr)", gap: 16, alignItems: "start" }}>
          <nav className="ox-nav" aria-label="Revision sections" style={{ ...panel, padding: 8, display: "flex", flexDirection: "column", gap: 2 }}>
            {NAV.map((n) => <button key={n.v} type="button" className={sec === n.v ? "on" : ""} onClick={(e) => { e.stopPropagation(); setScn(n.v); }}><I n={n.icon} s={15} /><span style={{ flex: 1 }}>{n.l}</span>{n.n && <span className="ox-n">{n.n}</span>}</button>)}
          </nav>
          <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>{body}</div>
        </div>}
      </>}
    </ProjShell>
  </div>;
}
type LvScn = "rodando" | "terminou" | "erro" | "nenhuma" | "loading";
function LiveMockup() {
  const theme = useGrokTheme(); const mono = theme.font.mono;
  const [scn, setScn] = useState<LvScn>("rodando");
  const [toast, say] = useToast();
  const run = scn === "rodando";
  const EV: [string, string, string, string, string?][] = [
    ["16:02", "bot", "Claude' Cadae session initiated", "implement · TASK-2 · Sonnet"],
    ["16:02", "eye", "Leu src/pix/qrcode.py", "e mais 2 arquivos do plano"],
    ["16:03", "edit", "Editou src/pix/qrcode.py", "+18 −2", "def gerar_br_code(chave, valor):\n    payload = montar_payload(chave, valor)\n    return payload + crc16(payload)"],
    ["16:03", "term", "Rodou pytest tests/test_qrcode.py -q", "3 passed in 0.41s", "...\n3 passed in 0.41s"],
    ["16:04", "lock", "No permission: git push", "The command is not released to the agent; it follows another path"],
  ];
  const side = <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
    <Panel title="Tarefas do agente" icon="checks" sub="3 de 5 feitas" pad={10}>
      {[["Ler o prompt e o plano", 1], ["Escrever TEST-3", 1], ["Implementar gerar_br_code", 1], ["Rotate verification", run ? 2 : scn === "terminou" ? 1 : 3], ["Atualizar tasks.md", scn === "terminou" ? 1 : 0]].map(([t, s]) => <div key={t as string} style={{ display: "flex", alignItems: "center", gap: 10, height: 30, fontSize: 13 }}>
        <span style={{ color: s === 1 ? C.ok : s === 2 ? C.agent : s === 3 ? C.bad : C.faint, display: "grid", width: 16 }}>{s === 1 ? <I n="check" s={15} /> : s === 2 ? <span className="om-pulse" style={{ width: 9, height: 9, borderRadius: 5, background: C.agent }} /> : s === 3 ? <I n="x" s={15} /> : <span style={{ width: 12, height: 12, borderRadius: 6, border: "1.5px solid currentColor" }} />}</span>
        <span style={{ color: s === 0 ? C.muted : C.text }}>{t}</span></div>)}
    </Panel>
    <Panel title="Arquivos tocados" icon="file" pad={10}>
      {[["src/pix/qrcode.py", "editou"], ["tests/test_qrcode.py", "editou"], ["src/pix/limite.py", "leu"]].map(([f, k]) => <div key={f} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 56px", alignItems: "center", height: 28, fontSize: 12.5 }}><span className="om-ell" style={{ fontFamily: mono }}>{f}</span><span style={{ color: k === "editou" ? C.text2 : C.faint, textAlign: "right" }}>{k}</span></div>)}
    </Panel>
    <Panel title="Atividades" icon="history" pad={10}>
      {[["implement", run ? "rodando" : scn === "erro" ? "falhou" : "ok", "4 min", 0.03], ["prompt", "ok", "1 min", 0.01], ["analyze", "ok", "40 s", 0.01]].map(([k, s, d, c]) => <div key={k as string} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 84px 64px", alignItems: "center", height: 32, fontSize: 12.5, whiteSpace: "nowrap" }}><span style={{ fontFamily: mono }}>{k}</span><Pill t={s === "rodando" ? "agent" : s === "falhou" ? "bad" : "ok"} pulse={s === "rodando"}>{s as string}</Pill><span className="om-n" style={{ textAlign: "right", color: C.faint }}>{usd(c as number)}</span></div>)}
    </Panel>
  </div>;
  const strip = run ? <div style={{ ...panel, borderColor: "#60a5fa50", padding: "12px 16px", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", minHeight: 64 }}>
      <span className="om-pulse" style={{ width: 10, height: 10, borderRadius: 5, background: C.agent }} />
      <div style={{ flex: "1 1 260px", minWidth: 0 }}><div style={{ fontWeight: 600 }}>Agent working now</div><div style={{ fontSize: 12.5, color: C.faint }}>implement · TASK-2 Generate Pix QR Code · Sonnet · 2 min ago · 14 actions · {usd(0.03)}</div></div>
      <Btn k="danger" icon="stop" onClick={() => say("Para o agente; o que ele fez fica")}>Parar</Btn></div>
    : scn === "terminou" ? <ActionBar t="you" icon="commit" msg="Activity completed: TASK-2 ready for your commit" sub="12 turnos · 4 min · US$ 0,03"><Btn k="you" icon="commit" onClick={() => say("Abre o commit da TASK-2")}>Ir para o commit</Btn></ActionBar>
    : <div role="alert" style={{ ...panel, borderColor: "#f8717150", padding: "12px 16px", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", minHeight: 64 }}><span style={{ color: "#fca5a5", display: "grid" }}><I n="alert" s={18} /></span><div style={{ flex: "1 1 260px" }}><div style={{ fontWeight: 600 }}>O agente parou: limite de uso do Claude atingido</div><div style={{ fontSize: 12.5, color: C.faint }}>Nada se perdeu: quando o limite voltar, tente de novo e o agente continua de onde parou.</div></div><Btn k="primary" icon="refresh" onClick={() => say("Tenta de novo")}>Tentar de novo</Btn></div>;
  return <div>
    <style>{CSS + PJ_CSS + SX}</style>
    <Switcher<LvScn> note="Activities and costs follow the bank of the orchid; transcription is illustrative." value={scn} onChange={setScn} options={[{ value: "rodando", label: "Agente rodando" }, { value: "terminou", label: "Terminou" }, { value: "erro", label: "Parou com erro" }, { value: "nenhuma", label: "No execution" }, { value: "loading", label: "Carregando" }]} />
    <ProjShell rail={1} mono={mono} say={say} toast={toast} waiting={scn === "terminou" ? 3 : 2} agents={run ? 1 : 0} tabs={[{ id: "33", title: "Pagamento por Pix", t: run ? "agent" : scn === "erro" ? "bad" : "you", on: true }]}>
      <CardHead id="33" type="feature" title="Pagamento por Pix" nav="live" onNav={(n) => say("Abre a aba " + n)} mono={mono} say={say} />
      {scn === "nenhuma" ? <Empty icon="pulse" title="No execution yet" text="Quando os agentes rodarem, cada passo aparece aqui em tempo real."><Btn k="primary" icon="play" onClick={() => say("Continua com os agentes")}>Continuar com os agentes</Btn></Empty>
      : scn === "loading" ? <><Skel h={64} r={16} /><div className="rs-b" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 300px", gap: 16 }}><Skel h={380} r={16} /><Skel h={380} r={16} /></div></>
      : <>{strip}
        <div className="rs-b" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 300px", gap: 16, alignItems: "start" }}>
          <Panel title="Transcript" icon="scroll" sub="O que o agente faz, passo a passo" pad={0}>
            {EV.map(([h, ic, t, d, out], i) => <div key={i} style={{ display: "grid", gridTemplateColumns: "48px 30px minmax(0,1fr)", gap: 10, padding: "12px 16px", borderTop: i ? "1px solid " + C.line : "none", alignItems: "start" }}>
              <span style={{ fontFamily: mono, fontSize: 12, color: C.faint, paddingTop: 5 }}>{h}</span>
              <span style={{ width: 28, height: 28, borderRadius: 8, display: "grid", placeItems: "center", background: C.rail, border: "1px solid " + C.line, color: ic === "lock" ? C.muted : C.text2 }}><I n={ic} s={14} /></span>
              <div style={{ minWidth: 0 }}><div style={{ fontSize: 13.5, fontWeight: 600 }}>{t}</div><div style={{ fontSize: 12.5, color: C.faint }}>{d}</div>
                {out && <pre style={{ margin: "8px 0 0", padding: "8px 10px", borderRadius: 10, background: C.bg, border: "1px solid " + C.line, fontFamily: mono, fontSize: 12, color: C.text2, whiteSpace: "pre-wrap" }}>{out}</pre>}</div>
            </div>)}
            {run && <div style={{ display: "grid", gridTemplateColumns: "48px 30px minmax(0,1fr)", gap: 10, padding: "12px 16px", borderTop: "1px solid " + C.line, alignItems: "center" }}><span style={{ fontFamily: mono, fontSize: 12, color: C.faint }}>agora</span><span className="om-pulse" style={{ width: 10, height: 10, borderRadius: 5, background: C.agent, justifySelf: "center" }} /><span style={{ fontSize: 13, color: C.agentInk }}>The agent is thinking...</span></div>}
            {scn === "erro" && <div style={{ display: "grid", gridTemplateColumns: "48px 30px minmax(0,1fr)", gap: 10, padding: "12px 16px", borderTop: "1px solid " + C.line, alignItems: "center" }}><span style={{ fontFamily: mono, fontSize: 12, color: C.faint }}>16:05</span><span style={{ color: "#fca5a5", justifySelf: "center", display: "grid" }}><I n="alert" s={16} /></span><span style={{ fontSize: 13, color: "#fca5a5" }}>Atividade terminou com erro: usage limit</span></div>}
          </Panel>
          {side}
        </div></>}
    </ProjShell>
  </div>;
}
function Check({ s }: { s: "ok" | "bad" | "warn" | "run" | "todo" }) {
  if (s === "run") return <span className="om-pulse" style={{ width: 10, height: 10, borderRadius: 5, background: C.agent, justifySelf: "center" }} />;
  const m = { ok: [C.ok, "check"], bad: [C.bad, "x"], warn: [C.you, "alert"], todo: [C.faint, ""] }[s];
  return <span style={{ width: 22, height: 22, borderRadius: 11, display: "grid", placeItems: "center", color: m[0], background: s === "todo" ? "transparent" : m[0] + "1f", border: "1.5px solid " + (s === "todo" ? C.line2 : m[0] + "66"), justifySelf: "center" }}>{m[1] && <I n={m[1]} s={13} />}</span>;
}
type DrScn = "parado" | "primeira" | "contexto" | "avisos" | "verificando";
function DoctorMockup() {
  const theme = useGrokTheme(); const mono = theme.font.mono;
  const [scn, setScn] = useState<DrScn>("parado");
  const [toast, say] = useToast();
  const CHECKS: [string, string, "ok" | "bad" | "warn", string, string][] = [
    ["Python", "3.15.2 (pipx)", "ok", "", "mandatory"],
    ["git", "git version 2.54.0", "ok", "", "mandatory"],
    ["Git user", "Wellintton Lisboa <wlisboa@outlook.com>", "ok", "", "mandatory"],
    ["Claude Code", "2.1.332", "ok", "", "recomendada"],
    ["Mod sdd-studio", "sdd-studio 1.29.1", "ok", "", "recomendada"],
    ["Arquivos do Orch Studio", scn === "parado" ? "skills/triage 1.8.1 no disco; 1.8.2 liberada" : "skills e templates na 2.12.0", scn === "parado" ? "bad" : "ok", "auto", "mandatory"],
    ["Contexto do projeto", scn === "contexto" ? "AGENTS.md without architecture and conventions" : "read 9 days ago", scn === "contexto" ? "bad" : "warn", "analyze", scn === "contexto" ? "blocks cards and sessions" : "does not block"],
    ["Sprint de hoje", "nenhuma sprint cobre 12/12", "warn", "sprint", "does not block"],
  ];
  const head = scn === "parado" ? { t: "bad" as Tone, title: "Orch is stopped in this project", text: "1 Compulsory pending. As longlguns, no card walks and no command of the orchid runs: neither in the studio, nor in the terminal, nor by agents." }
    : scn === "contexto" ? { t: "you" as Tone, title: "Falta o contexto do projeto", text: "Orch runsduzido and no card and no session starts before analysishiding: it makes agents understand the code before writing." }
    : scn === "primeira" ? { t: "violet" as Tone, title: "This machine has not yet been checked", text: "Depois de instalar ou atualizar o orch, o doctor roda uma vez antes de qualquer comando. Leva alguns segundos." }
    : { t: "ok" as Tone, title: "Em dia, com 2 avisos", text: "Nada bloqueia o trabalho. Os avisos abaixo melhoram o que os agentes fazem." };
  const table = (dlg: boolean) => <div style={{ ...panel, padding: 0, overflow: "hidden" }}>
    <div className="ox-th" style={{ gridTemplateColumns: "30px 170px minmax(0,1fr) 150px 170px" }}><span /><span>Verification</span><span>Detalhe</span><span>Situation</span><span style={{ textAlign: "right" }}>Action</span></div>
    {CHECKS.map(([n, d, s, act, req]) => <div key={n} className="ox-row" style={{ gridTemplateColumns: "30px 170px minmax(0,1fr) 150px 170px" }}>
      {scn === "verificando" ? <Check s={n === "Arquivos do Orch Studio" || n === "Contexto do projeto" || n === "Sprint de hoje" ? "run" : "ok"} /> : <Check s={s} />}
      <b style={{ fontSize: 13.5, fontWeight: 600 }}>{n}</b>
      <span className="om-ell" style={{ fontFamily: mono, fontSize: 12, color: C.muted }}>{d}</span>
      <span>{scn === "verificando" && (n === "Arquivos do Orch Studio" || n === "Contexto do projeto" || n === "Sprint de hoje") ? <Pill t="agent" pulse>verificando</Pill> : s === "ok" ? <Pill t="ok">em dia</Pill> : s === "bad" ? <Pill t="bad">pendente · {req === "mandatory" ? "bloqueia" : "bloqueia"}</Pill> : <Pill t="you">aviso</Pill>}</span>
      <span style={{ display: "flex", justifyContent: "flex-end" }}>{scn !== "verificando" && s !== "ok" && (act === "auto" ? <Btn k="primary" icon="wrench" onClick={() => say("Atualiza os arquivos do Orch Studio no projeto")}>Resolver</Btn> : act === "analyze" ? <Btn k={s === "bad" ? "primary" : "outline"} icon="sparkle" onClick={() => say("Start project analysis")}>Analisar</Btn> : act === "sprint" ? <Btn k="outline" icon="calendar" onClick={() => say("Open Sprint 3 starting today")}>Abrir a Sprint 3</Btn> : null)}</span>
    </div>)}
  </div>;
  return <div>
    <style>{CSS + PJ_CSS + SX}</style>
    <Switcher<DrScn> note="Checks and versions come from the global bank of the orchid (health checks) and the terminal of this machine." value={scn} onChange={setScn} options={[{ value: "parado", label: "Compulsory dependence" }, { value: "contexto", label: "Falta o contexto" }, { value: "primeira", label: "First verification" }, { value: "avisos", label: "Dialogue: up to date with warnings" }, { value: "verificando", label: "Verificando" }]} />
    <ProjShell rail={1} mono={mono} say={say} toast={toast} doctor={scn === "parado" || scn === "contexto" ? "bad" : "ok"} waiting={scn === "avisos" ? 2 : 0}
      overlay={scn === "avisos" ? <Dialog title="Orch-demo health" sub="orch doctor of this machine and this repository \u00b7 verified 5 min \u00b7 orch 2.12. 0" icon="heart" iconTone="ok" w={880} onClose={() => setScn("parado")} foot={<><span style={{ marginRight: "auto", fontSize: 12, color: C.faint }}>Checks are saved: they only run again on the next orch or Python version.</span><Btn k="outline" icon="refresh" onClick={() => say("Verifica de novo")}>Check again</Btn></>}>{table(true)}</Dialog> : undefined}>
      {scn === "avisos" ? <><PageHead title="orch-demo" eyebrow="Saturday, December 12" sub="The project screen is behind; the dialogue opens through the doctor's seal in the top bar." /><Skel h={300} r={16} /></> : <>
        <div style={{ ...panel, borderColor: TONE[head.t].bd, padding: 20, display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <span style={{ width: 48, height: 48, borderRadius: 14, display: "grid", placeItems: "center", background: TONE[head.t].bg, border: "1px solid " + TONE[head.t].bd, color: TONE[head.t].ink, flex: "none" }}><I n={scn === "primeira" ? "shield" : scn === "verificando" ? "heart" : "lock"} s={22} /></span>
          <div style={{ flex: "1 1 360px", minWidth: 0 }}><div style={{ ...ttl, fontSize: 19 }}>{scn === "verificando" ? "Checking the host and repository" : head.title}</div><div style={{ fontSize: 13.5, color: C.muted }}>{scn === "verificando" ? "Five of eight checks ready. It takes a few seconds." : head.text}</div></div>
          {scn === "parado" && <><Btn k="outline" icon="refresh" onClick={() => say("Verifica de novo")}>Check again</Btn><Btn k="primary" icon="wrench" onClick={() => say("Solve 1 automatic to-do")}>Solve automatics (1)</Btn></>}
          {scn === "contexto" && <Btn k="primary" icon="sparkle" onClick={() => say("Starts analysis")}>Analyze project</Btn>}
          {scn === "primeira" && <Btn k="primary" icon="shield" onClick={() => setScn("verificando")}>Verificar agora</Btn>}
        </div>
        {scn === "primeira" ? <Empty icon="shield" title="No verification yet" text="The doctor checks Python, git, Claude Code, the Arch Studio files and the project context. Then it won't run again until the orchid or Python changes." /> : table(false)}
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: C.faint }}><I n="term" s={14} />ou rode <span style={{ fontFamily: mono, color: C.text2, padding: "2px 8px", border: "1px solid " + C.line2, borderRadius: 6 }}>orch doctor --fix</span> no terminal<button type="button" className="ox-link" onClick={(e) => { e.stopPropagation(); say("Comando copiado"); }}><I n="copy" s={13} />Copiar</button></div>
      </>}
    </ProjShell>
  </div>;
}
type NcScn = "escrever" | "bug" | "tracker" | "bloqueado" | "erro";
function NewCardMockup() {
  const theme = useGrokTheme(); const mono = theme.font.mono;
  const [scn, setScn] = useState<NcScn>("escrever");
  const [toast, say] = useToast();
  const [size, setSize] = useState("auto");
  const type = scn === "bug" ? "bug" : "feature";
  const src = scn === "tracker" ? "tracker" : "escrever";
  const blocked = scn === "bloqueado";
  return <div>
    <style>{CSS + PJ_CSS + SX}</style>
    <Switcher<NcScn> note="Opens by /p/:pid/new, by the New card button, rail + or C key." value={scn} onChange={setScn} options={[{ value: "escrever", label: "Escrever o card" }, { value: "bug", label: "Bug com severidade" }, { value: "tracker", label: "Buscar no tracker" }, { value: "bloqueado", label: "Projeto sem contexto" }, { value: "erro", label: "Erro ao criar" }]} />
    <ProjShell rail={1} mono={mono} say={say} toast={toast} waiting={2}
      overlay={<Dialog title="Novo card" sub="A card goes from refinement to production. Agents do the job; you decide at every stage." icon="plus" w={640} onClose={() => say("Fecha e volta ao Home")}
        foot={<><span style={{ marginRight: "auto", fontSize: 12, color: C.faint, display: "inline-flex", alignItems: "center", gap: 6 }}><I n="play" s={12} />Agents start refining as soon as the card is created.</span><Btn k="outline" onClick={() => say("Cancel")}>Cancel</Btn><Btn k="primary" icon="sparkle" disabled={blocked} onClick={() => setScn("erro")}>Create and start</Btn></>}>
        {blocked && <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 12, border: "1px solid #f5a52455", background: "#f5a52412", fontSize: 13 }}><I n="lock" s={16} c={C.youInk} /><span style={{ flex: 1 }}>Analyze the project before: without context, cards and sessions do not start.</span><Btn k="you" icon="sparkle" onClick={() => say("Starts analysis")}>Analisar</Btn></div>}
        {scn === "erro" && <div role="alert" style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 12, border: "1px solid #f8717150", background: "#f8717112", fontSize: 13 }}><I n="alert" s={16} c="#fca5a5" /><span style={{ flex: 1 }}>Could not create the card: the orchid does not respond. What you wrote is still here.</span></div>}
        <div className="rs-b" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, opacity: blocked ? 0.5 : 1 }}>
          <Field label="De onde vem o card"><Seg<string> label="Origem" value={src} onChange={(v) => setScn(v === "tracker" ? "tracker" : "escrever")} options={[{ v: "escrever", l: "Escrever", icon: "edit" }, { v: "tracker", l: "Do tracker", icon: "search" }]} /></Field>
          <Field label="Tipo"><Seg<string> label="Tipo" value={type} onChange={(v) => setScn(v === "bug" ? "bug" : "escrever")} options={[{ v: "feature", l: "feature", icon: "sparkle" }, { v: "bug", l: "bug", icon: "bug" }, { v: "hotfix", l: "hotfix", icon: "bolt" }]} /></Field>
        </div>
        {src === "tracker" ? <>
          <QuickFilter label="Buscar no tracker" title="Estado" initial="pix" grow options={[{ k: "abertos", label: "Abertos" }, { k: "todos", label: "Todos" }]} />
          <div style={{ ...panel, borderRadius: 12, overflow: "hidden" }}>{[["ORCH-212", "Pagamento por Pix com QR dinâmico", "feature"], ["ORCH-219", "Pix: estorno parcial", "feature"], ["ORCH-224", "Pix QR does not open in iOS", "bug"]].map(([k, t, ty], i) => <div key={k} className="ox-row" style={{ gridTemplateColumns: "84px minmax(0,1fr) 70px", borderTop: i ? undefined : "none", background: i === 1 ? C.raised : undefined }}><span style={{ fontFamily: mono, fontSize: 12, color: C.faint }}>{k}</span><span className="om-ell" style={{ fontSize: 13.5 }}>{t}</span><span style={{ justifySelf: "end" }}><TypeChip type={ty} /></span></div>)}</div>
        </> : <div key={scn} style={{ display: "contents" }}>
          <Field label="Title"><input className="om-ctl" placeholder="O que muda, em poucas palavras" defaultValue={scn === "bug" ? "Report in CSV leaves with brokenvinha accents" : "Pagamento por Pix"} disabled={blocked} /></Field>
          <div style={{ display: "grid", gridTemplateColumns: scn === "bug" ? "1fr 1fr 1fr" : "1fr 1fr", gap: 14 }}>
            <Field label="Tamanho" hint="O agente sugere no refinamento"><select className="om-ctl" value={size} onChange={(e: ChangeEvent<HTMLSelectElement>) => setSize(e.target.value)}><option value="auto">O modelo escolhe</option><option value="small">small</option><option value="medium">medium</option><option value="large">large</option></select></Field>
            <Field label="Sprint" hint="Termina em 14/12"><select className="om-ctl" defaultValue="1"><option value="1">Sprint 1 · de hoje</option><option value="2">Sprint 2 · 15/12</option></select></Field>
            {scn === "bug" && <Field label="Severidade" hint="Muda a ordem na triagem"><select className="om-ctl" defaultValue="alta"><option value="critica">critical</option><option value="alta">alta</option><option value="media">medium</option><option value="baixa">baixa</option></select></Field>}
          </div>
          <Field label="Contexto para o refinamento" hint="The more the agent knows, the less doubt he returns."><textarea className="om-ctl" defaultValue={scn === "bug" ? "When exporting the monthly report, names like John and Conceicao come out as John. It happens in Windows Excel." : "Customer pays with Pix reading a QR Code. Respect the daily limit of the account."} disabled={blocked} /></Field>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><Btn k="outline" icon="plus" onClick={() => say("Anexa um arquivo ou print")}>Anexar</Btn>{scn === "bug" && <Pill t="neutral" noDot>relatorio-dez.csv · 12 KB</Pill>}</div>
        </div>}
      </Dialog>}>
      <PageHead title="orch-demo" eyebrow="Saturday, December 12" sub="The project screen is behind the dialogue." />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 12 }}>{[1, 2, 3, 4].map((k) => <Skel key={k} h={108} r={16} />)}</div>
      <Skel h={280} r={16} />
    </ProjShell>
  </div>;
}
type SpScn = "lista" | "detalhe" | "nova" | "encerrar" | "remover" | "semhoje" | "vazio" | "loading";
function Burn({ w = 520, h = 170 }: { w?: number; h?: number }) {
  const real = [4, 4, 4, 4, 3, 3, 3, 3, 3, 3]; const n = 11; const x = (i: number) => 30 + (i * (w - 40)) / (n - 1); const y = (v: number) => 12 + ((4 - v) / 4) * (h - 40);
  return <svg viewBox={"0 0 " + w + " " + h} width="100%" height={h} aria-label="Cards abertos por dia: hoje 3 de 4">
    {[0, 1, 2, 3, 4].map((v) => <g key={v}><line x1={30} x2={w - 10} y1={y(v)} y2={y(v)} stroke={C.line} strokeWidth={1} /><text x={20} y={y(v) + 4} fontSize={10} fill={C.faint} textAnchor="end">{v}</text></g>)}
    <line x1={x(0)} y1={y(4)} x2={x(n - 1)} y2={y(0)} stroke={C.faint} strokeWidth={1.5} strokeDasharray="5 5" />
    <polyline points={real.map((v, i) => x(i) + "," + y(v)).join(" ")} fill="none" stroke={C.violet} strokeWidth={2.5} strokeLinejoin="round" />
    <circle cx={x(9)} cy={y(3)} r={5} fill={C.violet} stroke={C.bg} strokeWidth={2} />
    {["30/11", "04/12", "09/12", "14/12"].map((d, i) => <text key={d} x={x([0, 4, 7, 10][i])} y={h - 6} fontSize={10} fill={C.faint} textAnchor="middle">{d}</text>)}
  </svg>;
}
function SprintsMockup() {
  const theme = useGrokTheme(); const mono = theme.font.mono;
  const [scn, setScn] = useState<SpScn>("lista");
  const [toast, say] = useToast();
  const [filter, setFilter] = useState("todas");
  const [days, setDays] = useState(10);
  const [off, setOff] = useState<string[]>(["01/01"]);
  const CARDS: [string, string, string, string, Tone, string, number][] = [["31", "Add two numbers", "feature", "Refinement", "you", "2 questions await you", 0.02], ["32", "Export report to CSV", "bug", "Triagem", "neutral", "pronto para os agentes", 0], ["33", "Pagamento por Pix", "feature", "Staging", "you", "Validate approval", 0.11], ["34", "Corrigir arredondamento", "hotfix", "Triagem", "agent", "agentes trabalhando", 0.01]];
  const list = <>
    <PageHead title="Sprints" sub="Globals: they are valid for all projects on this machine. Every card is born in a sprint; a novas cardless sprint can be removed."><Seg<string> label="Quais sprints" value={filter} onChange={setFilter} options={[{ v: "todas", l: "Todas", n: 2 }, { v: "abertas", l: "Abertas", n: 2 }, { v: "encerradas", l: "Encerradas", n: 0 }]} /><Btn k="primary" icon="plus" h={36} onClick={() => setScn("nova")}>Nova sprint</Btn></PageHead>
    {scn === "semhoje" && <ActionBar t="you" icon="calendar" msg="Nenhuma sprint cobre hoje" sub="New cards need one. Sprint 1 ended on 14/12 and Sprint 2 has not yet begun."><Btn k="you" icon="plus" onClick={() => setScn("nova")}>Create Next</Btn></ActionBar>}
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.3fr) minmax(0,1fr)", gap: 16 }}>
      <Panel title="Sprint 1 · de hoje" icon="flag" sub="30 Nov \u2013 14 Dec \u00b7 day 10 of 11 Useful" right={<Btn k="outline" iconRight="chev" onClick={() => setScn("detalhe")}>Abrir</Btn>}><Burn h={150} /></Panel>
      <div className="rs-b" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Kpi label="Cards na sprint" value="4" sub="1 entregue" t="neutral" icon="card" />
        <Kpi label="Esperam você" value="2" sub="31 e 33" t="you" icon="hand" />
        <Kpi label="Agentes trabalhando" value="1" sub="card 34" t="agent" icon="bot" />
        <Kpi label="Custo de IA" value={usd(0.14)} sub="na sprint" t="neutral" icon="coin" />
      </div>
    </div>
    <div style={{ ...panel, overflow: "hidden" }}>
      <style>{".om .sp-grid{grid-template-columns:minmax(0,1fr) 110px minmax(0,1.3fr) 56px 80px 88px 70px 136px 72px!important}@container om (max-width:900px){.om .sp-grid{grid-template-columns:minmax(0,1fr) minmax(0,1.4fr) 56px 136px 72px!important}.om .sp-grid>.sp-x{display:none!important}}"}</style><div className="ox-th sp-grid"><span>Sprint</span><span className="sp-x">Datas</span><span>Projects</span><span style={{ textAlign: "right" }}>Cards</span><span className="sp-x" style={{ textAlign: "right" }}>Shipped</span><span className="sp-x" style={{ textAlign: "right" }}>De primeira</span><span className="sp-x" style={{ textAlign: "right" }}>Custo</span><span>Situation</span><span /></div>
      {[["Sprint 2", "15/12 – 29/12", "", "0", "—", "—", "—", "neutral", "starts in 3 days"], ["Sprint 1", "30/11 – 14/12", "orch-demo 3|calculator 1", "4", "1", "100%", usd(0.14), "agent", "em andamento"]].map((r) => <div key={r[0]} className="ox-row sp-grid" style={{ cursor: "pointer" }} onClick={() => setScn("detalhe")}>
        <b style={{ fontWeight: 600 }}>{r[0]}</b><span className="om-n sp-x" style={{ fontSize: 13, color: C.muted }}>{r[1]}</span><span style={{ display: "flex", gap: 6, minWidth: 0, overflow: "hidden" }}>{r[2] ? r[2].split("|").map((x) => <span key={x} className="chip" style={{ color: C.text2 }}><I n="folder" s={12} />{x}</span>) : <span style={{ fontSize: 13, color: C.faint }}>nenhum ainda</span>}</span>{[3, 4, 5, 6].map((i) => <span key={i} className={i === 3 ? "om-n" : "om-n sp-x"} style={{ textAlign: "right", fontSize: 13 }}>{r[i]}</span>)}
        <span><Pill t={r[7] as Tone}>{r[8]}</Pill></span>
        <span style={{ display: "flex", justifyContent: "flex-end", gap: 2 }}><button type="button" className="om-ib" aria-label={"Editar " + r[0]} onClick={(e) => { e.stopPropagation(); setScn("nova"); }}><I n="edit" s={15} /></button><button type="button" className="om-ib" aria-label={"Remover " + r[0]} disabled={r[3] !== "0"} title={r[3] !== "0" ? "Tem 4 cards: mova-os para outra sprint antes" : "Remover"} style={{ opacity: r[3] !== "0" ? 0.35 : 1 }} onClick={(e) => { e.stopPropagation(); setScn("remover"); }}><I n="trash" s={15} /></button></span>
      </div>)}
    </div>
  </>;
  const detail = <>
    <PageHead eyebrow="Sprints ›" title="Sprint 1" sub="30 Nov \u2013 14 Dec \u00b7 Day 10 of 11 Useful \u00b7 Objective: Pix in production"><Btn k="outline" icon="flag" h={36} onClick={() => setScn("encerrar")}>Encerrar a sprint</Btn><Btn k="primary" icon="plus" h={36} onClick={() => say("Abre Novo card nesta sprint")}>Novo card nesta sprint</Btn></PageHead>
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1fr)", gap: 16 }}>
      <Panel title="Cards abertos por dia" icon="pulse" sub="hoje 3 de 4 · real e ideal"><Burn h={170} /><div style={{ display: "flex", gap: 14, fontSize: 12, color: C.faint }}><span><span style={{ display: "inline-block", width: 14, height: 3, background: C.violet, marginRight: 6, verticalAlign: "middle" }} />real</span><span><span style={{ display: "inline-block", width: 14, height: 0, borderTop: "2px dashed " + C.faint, marginRight: 6, verticalAlign: "middle" }} />ideal</span></div></Panel>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <Panel title="Where are the 4 cards" icon="layers">
          <div style={{ display: "flex", height: 12, borderRadius: 6, overflow: "hidden", gap: 2 }}><span style={{ flex: 2, background: C.you }} /><span style={{ flex: 1, background: C.agent }} /><span style={{ flex: 1, background: "#8a93b8" }} /></div>
          {[["you", "Esperam você", 2], ["agent", "Agentes trabalhando", 1], ["neutral", "Prontos para os agentes", 1]].map(([t, l, n]) => <div key={l as string} style={{ display: "grid", gridTemplateColumns: "12px 1fr 30px", alignItems: "center", gap: 8, height: 24, fontSize: 13 }}><span style={{ width: 8, height: 8, borderRadius: 4, background: TONE[t as Tone].dot }} /><span>{l}</span><b className="om-n" style={{ textAlign: "right", color: t === "you" ? C.youInk : C.text }}>{n}</b></div>)}
        </Panel>
        <Panel title="Who habilidades in sprint" icon="users">{[["AD", "Ana Dev", "4 cards · decidiu em 2"], ["WL", "Wellintton Lisboa", "0 cards"]].map(([a, n, d]) => <div key={n} style={{ display: "grid", gridTemplateColumns: "30px 1fr auto", alignItems: "center", gap: 10, height: 34 }}><span style={{ width: 28, height: 28, borderRadius: 14, border: "1.5px solid " + C.line2, display: "grid", placeItems: "center", fontSize: 11, fontWeight: 600, color: C.text2 }}>{a}</span><span style={{ fontSize: 13.5 }}>{n}</span><span style={{ fontSize: 12, color: C.faint }}>{d}</span></div>)}</Panel>
      </div>
    </div>
    <div style={{ ...panel, overflow: "hidden" }}>
      <div className="ox-th" style={{ gridTemplateColumns: "48px minmax(0,1.5fr) 110px 84px 120px minmax(0,1.2fr) 76px" }}><span>#</span><span>Card</span><span>Projeto</span><span>Tipo</span><span>Etapa</span><span>Situation</span><span style={{ textAlign: "right" }}>Custo</span></div>
      {CARDS.map(([id, t, ty, ph, tone, s, c]) => <div key={id} className="ox-row" style={{ gridTemplateColumns: "48px minmax(0,1.5fr) 110px 84px 120px minmax(0,1.2fr) 76px" }}><span style={{ fontFamily: mono, fontSize: 12.5, color: C.faint }}>{id}</span><b className="om-ell" style={{ fontWeight: 600 }}>{t}</b><span className="om-ell" style={{ fontSize: 13, color: C.muted }}>{id === "34" ? "calculator" : "orch-demo"}</span><span><TypeChip type={ty} /></span><span style={{ fontSize: 13, color: C.muted }}>{ph}</span><span><Pill t={tone} pulse={tone === "agent"}>{s}</Pill></span><span className="om-n" style={{ textAlign: "right", fontSize: 13 }}>{usd(c)}</span></div>)}
    </div>
  </>;
  const DAYS = ["30/12", "31/12", "01/01", "02/01", "05/01", "06/01", "07/01", "08/01", "09/01", "12/01", "13/01", "14/01"];
  return <div>
    <style>{CSS + PJ_CSS + SX}</style>
    <Switcher<SpScn> note="Global Sprints: Stay in the global bank of the orchid and apply for all projects. Cards 31 33 in the orchid; 34 in the calculator (example)." value={scn} onChange={setScn} options={[{ value: "lista", label: "Lista" }, { value: "detalhe", label: "Detalhe da sprint" }, { value: "nova", label: "Nova sprint" }, { value: "encerrar", label: "Encerrar sprint" }, { value: "remover", label: "Remover sprint" }, { value: "semhoje", label: "Nenhuma sprint hoje" }, { value: "vazio", label: "Primeira sprint" }, { value: "loading", label: "Carregando" }]} />
    <ProjShell rail={2} mono={mono} say={say} toast={toast} waiting={2} agents={1}
      overlay={<>
        {scn === "nova" && <Dialog title="Nova sprint" sub="Global, applies for all projects \u00b7 follows the numbering: Sprint 3" icon="flag" w={600} onClose={() => setScn("lista")} foot={<><Btn k="outline" onClick={() => setScn("lista")}>Cancelar</Btn><Btn k="primary" icon="check" onClick={() => { setScn("lista"); say("Cria a Sprint 3"); }}>Criar a Sprint 3</Btn></>}>
          <div className="rs-b" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}><Field label="Nome"><input className="om-ctl" defaultValue="Sprint 3" /></Field><Field label="Objetivo (opcional)"><input className="om-ctl" placeholder="O que o time quer entregar" /></Field></div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14, alignItems: "end" }}>
            <Field label="Home"><input className="om-ctl" defaultValue="30/12/2026" /></Field>
            <Field label="Useful days"><div style={{ display: "grid", gridTemplateColumns: "36px 1fr 36px", gap: 6 }}><Btn k="outline" icon="minus" h={36} title="Menos um dia" onClick={() => setDays(Math.max(1, days - 1))} /><span className="om-ctl om-n" style={{ display: "grid", placeItems: "center", fontWeight: 650 }}>{days}</span><Btn k="outline" icon="plus" h={36} title="Mais um dia" onClick={() => setDays(days + 1)} /></div></Field>
            <Field label="Fim · calculado"><span className="om-ctl" style={{ display: "flex", alignItems: "center", padding: "0 12px", color: C.muted }}>{DAYS[Math.min(days + off.length - 1, DAYS.length - 1)]}/{days + off.length > 2 ? "2027" : "2026"}</span></Field>
          </div>
          <Field label="Dias fora" hint="Click on a day to actriz to take it off the account. It is located in the actriz global bank of the orchid and is valid for all projects.">
            <div style={{ display: "grid", gridTemplateColumns: "repeat(6,1fr)", gap: 6 }}>{DAYS.slice(0, Math.min(DAYS.length, days + off.length)).map((d) => { const o = off.includes(d); return <button key={d} type="button" onClick={(e) => { e.stopPropagation(); setOff(o ? off.filter((x) => x !== d) : [...off, d]); }} style={{ height: 40, borderRadius: 10, border: "1px solid " + (o ? C.line : C.line2), background: o ? "transparent" : C.rail, color: o ? C.faint : C.text, textDecoration: o ? "line-through" : "none", fontSize: 12.5 }} className="om-n">{d}</button>; })}</div>
          </Field>
        </Dialog>}
        {scn === "remover" && <Dialog title="Remover a Sprint 2?" sub="She doesn'jado have cards on any project" icon="trash" iconTone="neutral" w={520} onClose={() => setScn("lista")} foot={<><Btn k="outline" onClick={() => setScn("lista")}>Cancelar</Btn><Btn k="danger" icon="trash" onClick={() => { setScn("lista"); say("Sprint 2 removida"); }}>Remover sprint</Btn></>}>
          <div style={{ fontSize: 13.5, color: C.muted }}>The sprint leaves the global bank and stops appearing on all projects. You can only remove a sprint without cards; with cards, close it and move the open ones.</div>
        </Dialog>}
        {scn === "encerrar" && <Dialog title="Encerrar a Sprint 1?" sub="1 delivered stays on it, with metrics" icon="flag" iconTone="neutral" w={560} onClose={() => setScn("detalhe")} foot={<><Btn k="outline" onClick={() => setScn("detalhe")}>Cancelar</Btn><Btn k="primary" icon="arrow" onClick={() => { setScn("lista"); say("Encerra e leva 3 cards para a Sprint 2"); }}>Encerrar e levar 3 para a Sprint 2</Btn></>}>
          <div style={{ fontSize: 13.5, color: C.muted }}>Os cards abertos passam para outra sprint. Cada um registra a passagem.</div>
          <Field label="Para"><select className="om-ctl" defaultValue="2"><option value="2">Sprint 2 · 15/12 – 29/12</option></select></Field>
          <div style={{ ...panel, borderRadius: 12, overflow: "hidden" }}>{CARDS.filter((c) => c[0] !== "33").map(([id, t, , ph], i) => <div key={id} className="ox-row" style={{ gridTemplateColumns: "48px minmax(0,1fr) 120px", borderTop: i ? undefined : "none", minHeight: 44 }}><span style={{ fontFamily: mono, fontSize: 12, color: C.faint }}>{id}</span><span className="om-ell" style={{ fontSize: 13.5 }}>{t}</span><span style={{ fontSize: 12.5, color: C.muted }}>{ph}</span></div>)}</div>
        </Dialog>}
      </>}>
      {scn === "loading" ? <><Skel h={40} w={300} /><div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 16 }}><Skel h={220} r={16} /><Skel h={220} r={16} /></div><Skel h={160} r={16} /></>
        : scn === "vazio" ? <><PageHead title="Sprints" sub="Os ciclos do time: todo card nasce numa sprint." /><Empty icon="flag" title="Nenhuma sprint ainda" text="Create the first to start creating cards. She starts today and only counts the working days."><Btn k="primary" icon="plus" onClick={() => setScn("nova")}>Nova sprint</Btn></Empty></>
        : scn === "detalhe" || scn === "encerrar" ? detail : list}
    </ProjShell>
  </div>;
}
function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={(e) => { e.stopPropagation(); onChange(!on); }} style={{ width: 44, height: 26, borderRadius: 13, border: "1px solid " + (on ? C.violet : C.line2), background: on ? C.violet : C.rail, position: "relative", flex: "none", padding: 0 }}><span style={{ position: "absolute", top: 3, left: on ? 21 : 3, width: 18, height: 18, borderRadius: 9, background: "#fff", transition: "left .15s" }} /></button>;
}
function Row({ icon, title, d, children }: { icon: string; title: string; d: ReactNode; children: ReactNode }) {
  return <div style={{ ...panel, borderRadius: 14, padding: "0 16px", minHeight: 76, display: "grid", gridTemplateColumns: "36px minmax(0,1fr) auto", alignItems: "center", gap: 14 }}>
    <span style={{ width: 36, height: 36, borderRadius: 10, display: "grid", placeItems: "center", background: C.rail, border: "1px solid " + C.line, color: C.muted }}><I n={icon} s={17} /></span>
    <div style={{ minWidth: 0, padding: "12px 0" }}><b style={{ fontSize: 14 }}>{title}</b><div style={{ fontSize: 12.5, color: C.faint }}>{d}</div></div>
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>{children}</div>
  </div>;
}
type PlScn = "tudo" | "busca" | "bloqueado" | "nada";
function PaletteMockup() {
  const theme = useGrokTheme(); const mono = theme.font.mono;
  const [scn, setScn] = useState<PlScn>("tudo");
  const [toast, say] = useToast();
  const [idx, setIdx] = useState(0);
  const q = scn === "busca" ? "pix" : scn === "nada" ? "kubernetes" : "";
  type Cmd = { g: string; l: string; h: string; icon: string; k?: string; t?: Tone; lock?: string };
  const all: Cmd[] = [
    { g: "Esperam você", l: "33 · Pagamento por Pix", h: "Validate approval", icon: "hand", t: "you" },
    { g: "Esperam você", l: "31 \u00b7 Add two numbers", h: "2 questions", icon: "hand", t: "you" },
    { g: "Actions", l: "Novo card", h: "C", icon: "plus", k: "C", lock: scn === "bloqueado" ? "Analise o projeto antes" : undefined },
    { g: "Actions", l: "New session", h: "S", icon: "chat", k: "S", lock: scn === "bloqueado" ? "Analise o projeto antes" : undefined },
    { g: "Actions", l: "Abrir o projeto no editor", h: "", icon: "ext" },
    { g: "Ir para", l: "Project files", h: "G A", icon: "filecode" },
    { g: "Ir para", l: "Sprints", h: "G S", icon: "flag" },
    { g: "Cards", l: "34 · Corrigir arredondamento", h: "agentes trabalhando", icon: "card", t: "agent" },
    { g: "Cards", l: "32 \u00b7cita Export report in CSV", h: "Triagem", icon: "card" },
    { g: "Projects", l: "Projeto calculator", h: "~/MoonSpace/projects/code/my/calculator", icon: "folder" },
    { g: "Projects", l: "Abrir outro projeto", h: "", icon: "folder" },
    { g: "Studio", l: "Settings", h: "language, code theme, flow", icon: "gear" },
  ];
  const cmds = q === "pix" ? [all[0], { g: "Arquivos", l: "src/pix/qrcode.py", h: "alterado", icon: "file" }, { g: "Arquivos", l: "src/pix/limite.py", h: "", icon: "file" }, { g: "Conhecimento", l: "ADR-001 \u00b7 Validate service limit", h: "do card 33", icon: "scale" }] as Cmd[] : q ? [] : all;
  let lastG = "";
  return <div>
    <style>{CSS + PJ_CSS + SX}</style>
    <Switcher<PlScn> note="Abre com ⌘K de qualquer tela. ↑↓ move, Enter abre, Esc fecha." value={scn} onChange={(v) => { setScn(v); setIdx(0); }} options={[{ value: "tudo", label: "Aberta" }, { value: "busca", label: "Buscando “pix”" }, { value: "bloqueado", label: "Blocked actions" }, { value: "nada", label: "Nada encontrado" }]} />
    <ProjShell rail={1} mono={mono} say={say} toast={toast} waiting={2}
      overlay={<div onClick={(e) => e.stopPropagation()} style={{ position: "absolute", inset: 0, background: "#04060ccc", display: "flex", justifyContent: "center", alignItems: "flex-start", padding: "70px 16px", zIndex: 40 }}>
        <div role="dialog" aria-label="Paleta de comandos" className="ox-pop" style={{ width: "100%", maxWidth: 620, background: C.panel2, border: "1px solid " + C.line2, borderRadius: 16, overflow: "hidden", boxShadow: "0 30px 80px -10px #000" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, height: 54, padding: "0 16px", borderBottom: "1px solid " + C.line2 }}><I n="search" s={18} c={C.muted} /><input key={scn} className="om-pal" defaultValue={q} placeholder="Search card, file, project or action..." style={{ flex: 1, height: 40, border: 0, outline: "none", fontSize: 15, background: "transparent" }} /><span style={{ fontFamily: mono, fontSize: 11, padding: "1px 6px", borderRadius: 5, border: "1px solid #3a4468", color: C.faint }}>esc</span></div>
          <div style={{ maxHeight: 400, overflow: "auto", padding: 6 }}>
            {cmds.length === 0 && <div style={{ padding: "28px 16px", textAlign: "center", color: C.muted, fontSize: 13.5 }}>Nada encontrado para “{q}”.<div style={{ fontSize: 12.5, color: C.faint, marginTop: 4 }}>Search for the card number, file or action.</div></div>}
            {cmds.map((c, i) => { const head = c.g !== lastG; lastG = c.g; return <div key={c.l}>
              {head && <div style={{ padding: "10px 10px 4px", fontSize: 11, fontWeight: 600, letterSpacing: ".04em", textTransform: "uppercase", color: c.t === "you" ? C.youInk : C.faint }}>{c.g}</div>}
              <div role="option" aria-selected={i === idx} aria-disabled={c.lock ? true : undefined} onMouseEnter={() => setIdx(i)} onClick={() => say(c.lock ? c.lock : "Abre " + c.l)} style={{ display: "grid", gridTemplateColumns: "28px minmax(0,1fr) auto", alignItems: "center", gap: 10, height: 40, padding: "0 10px", borderRadius: 10, cursor: "pointer", background: i === idx ? C.raised : "transparent", opacity: c.lock ? 0.6 : 1 }}>
                <span style={{ width: 26, height: 26, borderRadius: 7, display: "grid", placeItems: "center", color: c.t ? TONE[c.t].ink : C.muted, background: c.t ? TONE[c.t].bg : "transparent" }}><I n={c.lock ? "lock" : c.icon} s={15} /></span>
                <span className="om-ell" style={{ fontSize: 13.5 }}>{c.l}</span>
                <span style={{ fontSize: 12, color: c.lock ? C.youInk : c.t ? TONE[c.t].ink : C.faint, fontFamily: c.k || c.h.startsWith("G ") ? mono : undefined }}>{c.lock ?? c.h}</span>
              </div></div>; })}
          </div>
          <div style={{ display: "flex", gap: 14, padding: "8px 16px", borderTop: "1px solid " + C.line, fontSize: 11.5, color: C.faint }}><span>↑↓ mover</span><span>↵ abrir</span><span>esc fechar</span><span style={{ marginLeft: "auto" }}>orch-demo</span></div>
        </div>
      </div>}>
      <Skel h={40} w={300} /><div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12 }}>{[1, 2, 3, 4].map((k) => <Skel key={k} h={108} r={16} />)}</div><Skel h={280} r={16} />
    </ProjShell>
  </div>;
}
type StScn = "perfil" | "interface" | "modelos" | "fluxo" | "loading" | "erro";
function SettingsMockup() {
  const theme = useGrokTheme(); const mono = theme.font.mono;
  const [scn, setScn] = useState<StScn>("perfil");
  const [toast, say] = useToast();
  const [lang, setLang] = useState("pt"); const [mode, setMode] = useState("etapa"); const [where, setWhere] = useState("mim");
  const [startOn, setStartOn] = useState(true); const [auto, setAuto] = useState(false);
  const NAV: { v: StScn; l: string; icon: string }[] = [{ v: "perfil", l: "Perfil", icon: "user" }, { v: "interface", l: "Interface", icon: "palette" }, { v: "modelos", l: "Modelos", icon: "sparkle" }, { v: "fluxo", l: "Fluxo dos agentes", icon: "route" }];
  const sec = NAV.some((n) => n.v === scn) ? scn : "perfil";
  const STEPS: [string, string, string, number, string][] = [["specify", "Refinement", "Sonnet", 2, "92%"], ["plan", "Technical analysis", "Opus", 4, "88%"], ["test-design", "Test plan", "Sonnet", 2, "95%"], ["tasks", "Development plan", "Sonnet", 2, "90%"], ["prompt", "Prompts", "Haiku", 1, "97%"], ["implement", "Implementation", "Sonnet", 2, "81%"], ["review", "Code review", "Opus", 4, "—"], ["signoff", "Signoff", "Haiku", 1, "100%"]];
  let body: ReactNode = null;
  if (sec === "perfil") body = <>
    <div><h3 style={{ margin: 0, fontSize: 20 }}>Perfil</h3><div style={{ fontSize: 13, color: C.muted }}>Who signs every card, decision and execution. Name and e-mail come from git; the photo is in the Orchid Studio.</div></div>
    <div style={{ ...panel, borderRadius: 14, padding: 16, display: "flex", alignItems: "center", gap: 16 }}>
      <span style={{ width: 64, height: 64, borderRadius: 32, border: "2px solid #f7f8fc", display: "grid", placeItems: "center", color: "#c4b5fd", fontSize: 20, fontWeight: 600, flex: "none" }}>WL</span>
      <div style={{ flex: 1 }}><b style={{ fontSize: 15 }}>Wellintton Lisboa</b><div style={{ fontSize: 12.5, color: C.faint }}>wlisboa@outlook.com · is your id in the orchid</div></div>
      <Btn k="outline" icon="camera" onClick={() => say("Escolhe uma imagem PNG, JPG ou WebP")}>Trocar foto</Btn>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
      <Field label="Nome" hint="From git \u00b7 goes for all repositories of this machine"><input className="om-ctl" defaultValue="Wellintton Lisboa" /></Field>
      <Field label="E-mail" hint="Switching changes who you are in the orchid; the old records are in the previous email."><input className="om-ctl" defaultValue="wlisboa@outlook.com" /></Field>
    </div>
    <div style={{ ...panel, borderRadius: 14, padding: "4px 16px" }}>{[["Host", "MacBook de Wellintton"], ["Terminal", "zsh · iTerm2"], ["Desde", "30 de novembro de 2026"]].map(([k, v]) => <div key={k} style={{ display: "grid", gridTemplateColumns: "140px 1fr", height: 36, alignItems: "center", fontSize: 13, borderTop: k === "Host" ? "none" : "1px solid " + C.line }}><span style={{ color: C.faint }}>{k}</span><span>{v}</span></div>)}</div>
  </>;
  if (sec === "interface") body = <>
    <div><h3 style={{ margin: 0, fontSize: 20 }}>Interface</h3><div style={{ fontSize: 13, color: C.muted }}>Valem para todos os projetos, neste navegador ou no Orch Studio.</div></div>
    <Row icon="globe" title="Idioma" d="A interface muda na hora. Os documentos dos cards continuam no idioma do projeto."><Seg<string> label="Idioma" value={lang} onChange={setLang} options={[{ v: "pt", l: "Português" }, { v: "en", l: "English" }, { v: "es", l: "Español" }]} /></Row>
    <Row icon="code" title="Code theme" d="Code colors in Files, Review and document blocks."><select className="om-ctl" defaultValue="cursor" style={{ width: 180 }}><option value="cursor">Cursor Dark</option><option value="gh">GitHub Dark</option><option value="one">One Dark Pro</option><option value="mono">Monokai</option></select></Row>
    <div style={{ borderRadius: 12, overflow: "hidden", border: "1px solid " + C.line, background: C.bg, fontFamily: mono, fontSize: 12.5, lineHeight: "20px", padding: "10px 14px" }}><span style={{ color: "#c4b5fd" }}>def</span> <span style={{ color: "#93c5fd" }}>gerar_br_code</span>(chave, valor):<br />{"    "}<span style={{ color: "#c4b5fd" }}>return</span> montar_payload(chave, valor) + crc16(<span style={{ color: "#86efac" }}>"6304"</span>)</div>
  </>;
  if (sec === "modelos") body = <>
    <div><h3 style={{ margin: 0, fontSize: 20 }}>Modelos</h3><div style={{ fontSize: 13, color: C.muted }}>Qual LLM roda cada etapa do card no Claude Code.</div></div>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
      <Field label="Onde salvar" hint={where === "mim" ? "Only on this machine ( Os/.config/orch) outside git. You win what the team has chosen." : "In .orch/config.json, no git: goes for everyone and becomes a change for you to commit."}><Seg<string> label="Onde salvar" value={where} onChange={setWhere} options={[{ v: "mim", l: "Just for me", icon: "user" }, { v: "time", l: "Time · git", icon: "users" }]} /></Field>
      <Field label="Escolha do modelo" hint={mode === "auto" ? "O studio escolhe pelo tipo de trabalho e registra qual rodou." : mode === "fixo" ? "A model only for all stages." : "The step you do not change uses the suggested."}><Seg<string> label="Escolha do modelo" value={mode} onChange={setMode} options={[{ v: "auto", l: "Automatic" }, { v: "fixo", l: "Fixo" }, { v: "etapa", l: "Por etapa" }]} /></Field>
    </div>
    <div style={{ ...panel, borderRadius: 14, overflow: "hidden", opacity: mode === "etapa" ? 1 : 0.5 }}>
      <div className="ox-th" style={{ gridTemplateColumns: "minmax(0,1.4fr) 150px 90px 120px" }}><span>Etapa</span><span>Modelo</span><span>Custo</span><span style={{ textAlign: "right" }}>De primeira · 30 d</span></div>
      {STEPS.map(([k, l, m, c, p]) => <div key={k} className="ox-row" style={{ gridTemplateColumns: "minmax(0,1.4fr) 150px 90px 120px", minHeight: 46 }}><span style={{ minWidth: 0 }}><b style={{ fontSize: 13, fontWeight: 600 }}>{l}</b> <span style={{ fontFamily: mono, fontSize: 11.5, color: C.faint }}>{k}</span></span><select className="om-ctl" defaultValue={m} disabled={mode !== "etapa"} style={{ height: 32 }}><option>Haiku</option><option>Sonnet</option><option>Opus</option></select><span style={{ display: "flex", gap: 3 }} title={"custo " + c + " de 4"}>{[1, 2, 3, 4].map((i) => <span key={i} style={{ width: 8, height: 8, borderRadius: 2, background: i <= c ? C.muted : C.line2 }} />)}</span><span className="om-n" style={{ textAlign: "right", fontSize: 13 }}>{p}</span></div>)}
    </div>
    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 12.5 }}><span style={{ color: C.faint }}>Available in the Claude Code · tested 2 days ago</span><Pill t="ok">Haiku</Pill><Pill t="ok">Sonnet</Pill><Pill t="ok">Opus</Pill><Pill t="neutral">Fable · not tested</Pill><span style={{ flex: 1 }} /><Btn k="outline" icon="refresh" onClick={() => say("Make a minimum call to each model")}>Testar de novo</Btn></div>
  </>;
  if (sec === "fluxo") body = <>
    <div><h3 style={{ margin: 0, fontSize: 20 }}>Fluxo dos agentes</h3><div style={{ fontSize: 13, color: C.muted }}>Como os agentes andam pelo card. Nenhuma das duas aprova nada por você.</div></div>
    <Row icon="card" title="Start refinement when creating a card" d={startOn ? "Ligado: os agentes leem o pedido e escrevem a spec assim que o card nasce." : "Off: the card stays at Home, waiting for you to start."}><Toggle on={startOn} onChange={setStartOn} label="Start refinement when creating" /></Row>
    <Row icon="play" title="Seguir com os agentes depois de aprovar" d={auto ? "Connected: By approving one step, the agents begin the next one alone." : "Desligado: o card espera você clicar em Continuar com os agentes."}><Toggle on={auto} onChange={setAuto} label="Seguir depois de aprovar" /></Row>
  </>;
  return <div>
    <style>{CSS + PJ_CSS + SX}</style>
    <Switcher<StScn> note="Opens by the settings icon in the top bar; the avatar opens directly in Profile. Name, e-mail and templates follow the actual data of this machine. Version is at the bottom of the navigation; dialog About being removed." value={scn} onChange={setScn} options={[{ value: "perfil", label: "Perfil" }, { value: "interface", label: "Interface" }, { value: "modelos", label: "Modelos" }, { value: "fluxo", label: "Fluxo dos agentes" }, { value: "loading", label: "Carregando" }, { value: "erro", label: "Erro ao salvar" }]} />
    <ProjShell rail={1} mono={mono} say={say} toast={toast} waiting={2}
      overlay={<div onClick={(e) => e.stopPropagation()} style={{ position: "absolute", inset: 0, background: "#04060ccc", display: "flex", justifyContent: "center", alignItems: "flex-start", padding: "40px 16px", zIndex: 40 }}>
        <div role="dialog" aria-label="Settings" className="ox-pop" style={{ width: "100%", maxWidth: 900, height: 600, background: C.panel2, border: "1px solid " + C.line2, borderRadius: 18, overflow: "hidden", boxShadow: "0 30px 80px -10px #000", display: "grid", gridTemplateColumns: "230px minmax(0,1fr)" }}>
          <nav className="ox-nav" style={{ background: C.rail, borderRight: "1px solid " + C.line, padding: 12, display: "flex", flexDirection: "column", gap: 2 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 8px 12px", ...ttl }}><I n="gear" s={17} />Settings</div>
            {NAV.map((n) => <button key={n.v} type="button" className={sec === n.v ? "on" : ""} onClick={(e) => { e.stopPropagation(); setScn(n.v); }}><I n={n.icon} s={16} />{n.l}</button>)}
            <div style={{ marginTop: "auto", display: "flex", alignItems: "center", gap: 10, padding: "10px 8px 2px", borderTop: "1px solid " + C.line }}><span style={{ width: 32, height: 32, borderRadius: 16, border: "1.5px solid #f7f8fc", display: "grid", placeItems: "center", color: "#c4b5fd", fontSize: 11.5, fontWeight: 600 }}>WL</span><span style={{ minWidth: 0 }}><b style={{ display: "block", fontSize: 13 }}>Wellintton Lisboa</b><span style={{ fontFamily: mono, fontSize: 11.5, color: C.faint }}>orch 2.12.0</span></span></div>
          </nav>
          <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
            <div style={{ display: "flex", justifyContent: "flex-end", padding: "10px 12px 0" }}><button type="button" className="om-ib" aria-label="Fechar" onClick={() => say("Close settings")}><I n="x" s={18} /></button></div>
            <div style={{ flex: 1, overflow: "auto", padding: "0 24px 20px", display: "flex", flexDirection: "column", gap: 14 }}>
              {scn === "loading" ? <><Skel h={26} w={180} /><Skel h={76} r={14} /><Skel h={76} r={14} /><Skel h={76} r={14} /></> : body}
              {scn === "erro" && <div role="alert" style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 12, border: "1px solid #f8717150", background: "#f8717112", fontSize: 13 }}><I n="alert" s={16} c="#fca5a5" /><span style={{ flex: 1 }}>Could not save on git: the repository has a merge in progress.</span><Btn k="primary" icon="refresh" onClick={() => setScn("perfil")}>Tentar de novo</Btn></div>}
            </div>
            {(sec === "perfil") && scn !== "loading" && <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, padding: "12px 24px", borderTop: "1px solid " + C.line }}><Btn k="outline" onClick={() => say("Descarta")}>Descartar</Btn><Btn k="primary" icon="check" onClick={() => setScn("erro")}>Salvar no git</Btn></div>}
          </div>
        </div>
      </div>}>
      <Skel h={40} w={300} /><Skel h={300} r={16} />
    </ProjShell>
  </div>;
}
type PpScn = "novo" | "projeto" | "detalhes" | "update" | "updateerro";
function PopoversMockup() {
  const theme = useGrokTheme(); const mono = theme.font.mono;
  const [scn, setScn] = useState<PpScn>("novo");
  const [toast, say] = useToast();
  const pop = (right: number, w: number, children: ReactNode) => <div onClick={(e) => e.stopPropagation()} className="ox-pop" style={{ position: "absolute", top: 58, right, width: w, background: "#1a2240", border: "1px solid " + C.line2, borderRadius: 16, boxShadow: "0 18px 48px -16px #000000b3", zIndex: 40, overflow: "hidden" }}>{children}</div>;
  const proj = <div onClick={(e) => e.stopPropagation()} className="pop" role="menu" aria-label="Projects abertos" style={{ top: 56, left: 70, width: 340, padding: 8, gap: 2 }}>
    <div style={{ padding: "4px 10px 6px", ...lab }}>Projects abertos</div>
    {([["orch-demo", "~/code/orch-demo", "main", true, true], ["calculator", "~/code/calculator", "card/07", false, true], ["phone", "~/code/phone", "", false, false]] as [string, string, string, boolean, boolean][]).map(([n, path, br, on, ok]) => <button key={n} type="button" role="menuitem" className="menu-i" disabled={!ok} title={ok ? undefined : "Folder not found"} onClick={() => say("Vai para " + n)} style={{ height: 48, opacity: ok ? 1 : 0.45 }}>
      <span style={{ width: 18, display: "grid", placeItems: "center", color: on ? "#86efac" : C.muted }}><I n={on ? "check" : "folder"} s={15} /></span>
      <span style={{ minWidth: 0, flex: 1 }}><span style={{ display: "block", fontWeight: on ? 600 : 500 }}>{n}</span><span className="om-ell" style={{ display: "block", fontFamily: mono, fontSize: 11.5, color: C.faint }}>{ok ? path : path + "\u00b7 folder not found"}</span></span>
      {br && <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontFamily: mono, fontSize: 11.5, color: C.muted, flex: "none" }}><I n="branch" s={12} />{br}</span>}
    </button>)}
    <div className="menu-sep" />
    <button type="button" role="menuitem" className="menu-i" onClick={() => say("Vai para Projects")}><I n="folder" s={16} />Ver todos os projetos</button>
  </div>;
  const novo = <div onClick={(e) => e.stopPropagation()} className="ox-pop" style={{ position: "absolute", top: 278, left: 64, width: 340, background: "#1a2240", border: "1px solid " + C.line2, borderRadius: 14, boxShadow: "0 18px 48px -16px #000000b3", zIndex: 40, padding: 6 }}>
    <div style={{ padding: "6px 10px", ...lab }}>Novo</div>
    {[["card", "Novo card", "From refining to production", "C"], ["chat", "New session", "Conversa com o agente fora de um card", "S"]].map(([ic, t, d, k], i) => <div key={t} onClick={() => say("Abre " + t)} style={{ display: "grid", gridTemplateColumns: "32px 1fr auto", alignItems: "center", gap: 10, height: 54, padding: "0 10px", borderRadius: 10, background: i === 0 ? C.raised : "transparent", cursor: "pointer" }}><span style={{ width: 32, height: 32, borderRadius: 9, display: "grid", placeItems: "center", background: C.raised, color: C.text2 }}><I n={ic} s={16} /></span><span><b style={{ display: "block", fontSize: 13.5 }}>{t}</b><span style={{ fontSize: 12, color: C.faint }}>{d}</span></span><span style={{ fontFamily: mono, fontSize: 11, padding: "1px 6px", borderRadius: 5, border: "1px solid #3a4468", color: C.faint }}>{k}</span></div>)}
    <div style={{ padding: "6px 10px 4px", fontSize: 11.5, color: C.faint, borderTop: "1px solid " + C.line, marginTop: 4 }}>Clicking + creates the same as last time (card).</div>
  </div>;
  const det = <div onClick={(e) => e.stopPropagation()} className="ox-pop" style={{ position: "absolute", top: 160, left: 300, width: 360, background: "#1a2240", border: "1px solid " + C.line2, borderRadius: 16, boxShadow: "0 18px 48px -16px #000000b3", zIndex: 40, padding: 16, display: "flex", flexDirection: "column", gap: 4 }}>
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}><TypeChip type="feature" /><span style={{ fontFamily: mono, fontSize: 12.5 }}>#33</span><b>Pagamento por Pix</b></div>
    {[["Tamanho", "medium · sugerido pelo agente specify"], ["Sprint", "Sprint 1 · 30/11 – 14/12"], ["Branch", "card/33"], ["Criado", "10/12, 18:22 · Ana Dev"], ["Etapa", "Staging · espera você"], ["Custo de IA", usd(0.11) + " · 15 atividades"], ["Pasta", "specs/33/"]].map(([k, v]) => <div key={k} style={{ display: "grid", gridTemplateColumns: "100px 1fr", alignItems: "center", height: 30, fontSize: 13, borderTop: "1px solid " + C.line }}><span style={{ color: C.faint }}>{k}</span><span className="om-ell" style={{ fontFamily: k === "Branch" || k === "Pasta" ? mono : undefined, color: k === "Etapa" ? C.youInk : C.text }}>{v}</span></div>)}
    <div style={{ display: "flex", gap: 8, marginTop: 8 }}><Btn k="outline" icon="copy" onClick={() => say("Copia a branch")}>Copiar branch</Btn><Btn k="outline" icon="ext" onClick={() => say("Abre specs/33 no editor")}>Abrir no editor</Btn></div>
  </div>;
  const upd = <div onClick={(e) => e.stopPropagation()} className="ox-pop" role="dialog" aria-label="Organisation" style={{ position: "absolute", left: 64, bottom: 52, width: 368, background: C.panel2, border: "1px solid " + C.line2, borderRadius: 16, boxShadow: "0 18px 48px -16px #000000b3", zIndex: 40, padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}><span style={{ width: 40, height: 40, borderRadius: 12, display: "grid", placeItems: "center", background: C.raised, border: "1px solid " + C.line2, color: C.text2 }}><I n="update" s={20} /></span><div style={{ flex: 1 }}><b style={{ display: "block" }}>{scn === "update" ? "New version 2.13.0" : "I couldn't check."}</b><span style={{ fontFamily: mono, fontSize: 12, color: C.faint }}>{scn === "update" ? "You're on 2.12.0." : "you are on 2.12.0 \u00b7 no connection tooficial"}</span></div>{scn === "update" ? <Pill t="agent">nova</Pill> : <Pill t="bad">erro</Pill>}</div>
    {scn === "update" && <div style={{ ...panel, borderRadius: 12, padding: "8px 14px" }}><div style={{ ...lab, marginBottom: 4 }}>Novidades</div>{["Palette K with top decisions", "Diff side by side in guided review", "Step models with approval rate"].map((t) => <div key={t} style={{ display: "flex", gap: 8, fontSize: 13, minHeight: 28, alignItems: "center" }}><span style={{ color: C.okInk, display: "grid" }}><I n="check" s={14} /></span>{t}</div>)}</div>}
    <div style={{ fontSize: 12.5, color: C.faint }}>Last checked today, 15:20 · the studio checks alone twice a day. Installed from pipx · pypi.</div>
    <div style={{ display: "flex", gap: 8 }}><Btn k="outline" icon="refresh" onClick={() => say("Check updates")}>Verificar agora</Btn>{scn === "update" && <Btn k="primary" icon="update" onClick={() => say("Atualiza para 2.13.0")}>Atualizar para 2.13.0</Btn>}</div>
  </div>;
  return <div>
    <style>{CSS + PJ_CSS + SX}</style>
    <Switcher<PpScn> note="Project menu by project name in the top bar; New by rail +; Details by the title of the card; version and novelties (illustrative) by the update icon on the rail. Notifications gained their own screen (Notifications); the About dialog was removed." value={scn} onChange={setScn} options={[{ value: "novo", label: "Menu Novo" }, { value: "projeto", label: "Menu do projeto" }, { value: "detalhes", label: "Detalhes do card" }, { value: "update", label: "Update" }, { value: "updateerro", label: "Unconnected update" }]} />
    <ProjShell rail={1} mono={mono} say={say} toast={toast} waiting={2} tabs={scn === "detalhes" ? [{ id: "33", title: "Pagamento por Pix", t: "you", on: true }] : []}
      overlay={scn === "projeto" ? proj : scn === "novo" ? novo : scn === "detalhes" ? det : upd}>
      <Skel h={40} w={300} /><div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12 }}>{[1, 2, 3, 4].map((k) => <Skel key={k} h={108} r={16} />)}</div><Skel h={280} r={16} />
    </ProjShell>
  </div>;
}
const TREE: [number, string, "d" | "f", string?][] = [[0, ".orch", "d"], [0, "specs", "d"], [1, "31", "d"], [1, "33", "d"], [2, "spec.md", "f"], [2, "plan.md", "f"], [2, "tasks.md", "f"], [0, "src", "d"], [1, "app.py", "f"], [1, "pix", "d"], [2, "limite.py", "f", "M"], [2, "qrcode.py", "f", "A"], [2, "config.py", "f", "M"], [0, "tests", "d"], [1, "test_limite.py", "f", "A"], [0, "AGENTS.md", "f"], [0, "CLAUDE.md", "f"], [0, "unit_suite.py", "f"]];
const CODE = ["from .config import limites", "from .gateway import gateway", "", "class LimiteExcedido(Exception):", "    pass", "", "def pagar_pix(conta, valor, qr):", "    limite = limites.diario(conta)", "    if valor > limite.disponivel:", "        raise LimiteExcedido(limite)", "    return gateway.enviar(qr, valor)"];
function Letter({ k }: { k: string }) { const c = k === "A" ? C.okInk : k === "D" ? "#fca5a5" : C.agentInk; return <span style={{ width: 18, fontFamily: "ui-monospace, Menlo, monospace", fontSize: 11.5, fontWeight: 700, color: c, textAlign: "center" }}>{k}</span>; }
function Tree({ mono, sel, onSel }: { mono: string; sel: string; onSel: (f: string) => void }) {
  return <div style={{ display: "flex", flexDirection: "column", padding: "4px 6px" }}>{TREE.map(([d, n, t, g], i) => <div key={i} onClick={(e) => { e.stopPropagation(); if (t === "f") onSel(n); }} style={{ display: "grid", gridTemplateColumns: "16px minmax(0,1fr) 18px", alignItems: "center", gap: 6, height: 28, paddingLeft: 8 + d * 14, paddingRight: 6, borderRadius: 7, cursor: "pointer", background: sel === n ? C.raised : "transparent", color: t === "d" ? C.text2 : C.text, fontSize: 13 }}>
    <span style={{ color: t === "d" ? C.faint : C.muted, display: "grid" }}><I n={t === "d" ? "chevdown" : "file"} s={13} /></span><span className="om-ell" style={{ fontFamily: t === "f" ? mono : undefined, fontSize: t === "f" ? 12.5 : 13 }}>{n}</span>{g ? <Letter k={g} /> : <span />}</div>)}</div>;
}
function CodeView({ mono, lines, start = 1, hl }: { mono: string; lines: string[]; start?: number; hl?: [number, number] }) {
  return <div style={{ fontFamily: mono, fontSize: 12.5, lineHeight: "21px", padding: "8px 0", background: C.bg, flex: 1 }}>{lines.map((l, i) => { const n = i + start; const on = hl && n >= hl[0] && n <= hl[1]; return <div key={i} style={{ display: "grid", gridTemplateColumns: "48px 1fr", background: on ? C.raised : "transparent", boxShadow: on ? "inset 2px 0 0 " + C.violet : "none" }}><span style={{ textAlign: "right", paddingRight: 14, color: on ? C.text2 : "#8a93b8" }}>{n}</span><span style={{ whiteSpace: "pre", color: l.startsWith("def") || l.startsWith("class") || l.startsWith("from") ? C.text2 : C.text2 }}>{l}</span></div>; })}</div>;
}
function Pane({ children, w, style, cls }: { children: ReactNode; w?: number; style?: CSSProperties; cls?: string }) { return <div className={cls} style={{ flex: w ? "0 0 " + w + "px" : "1 1 0", minWidth: 0, display: "flex", flexDirection: "column", borderRight: "1px solid " + C.line, ...style }}>{children}</div>; }
function PaneHead({ children }: { children: ReactNode }) { return <div style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 52, padding: "0 12px", borderBottom: "1px solid " + C.line, flex: "none" }}>{children}</div>; }
type FlScn = "arquivo" | "md" | "git" | "limpo" | "binario" | "loading" | "erro";
function FilesMockup() {
  const theme = useGrokTheme(); const mono = theme.font.mono;
  const [scn, setScn] = useState<FlScn>("arquivo");
  const [toast, say] = useToast();
  const [sel, setSel] = useState("limite.py");
  const git = scn === "git" || scn === "limpo";
  const file = scn === "md" ? "AGENTS.md" : scn === "binario" ? "logo.png" : sel;
  const left = git ? <>
    <div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 8, borderBottom: "1px solid " + C.line }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: C.faint }}><I n="branch" s={13} /><span style={{ fontFamily: mono, color: C.text2 }}>card/33</span><span style={{ marginLeft: "auto" }}>{scn === "limpo" ? "em dia com origin" : "2 para enviar"}</span></div>
      <textarea className="om-ctl" placeholder="Mensagem (⌘↵ commita em card/33)" style={{ minHeight: 64 }} defaultValue={scn === "git" ? "#33 TASK-2: Gerar QR Code Pix" : ""} disabled={scn === "limpo"} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 34px 34px", gap: 6 }}><Btn k={scn === "limpo" ? "outline" : "you"} icon="commit" disabled={scn === "limpo"} onClick={() => say("Commita 2 arquivos no stage")}>Commitar</Btn><Btn k="outline" icon="sparkle" title="Write message in flow pattern from diff" onClick={() => say("O agente escreve a mensagem")} /><Btn k="outline" icon="push" title="Enviar (push)" onClick={() => say("Envia 2 commits")} /></div>
    </div>
    {scn === "limpo" ? <div style={{ padding: "24px 16px", textAlign: "center", fontSize: 13, color: C.muted }}><span style={{ color: C.okInk, display: "inline-grid" }}><I n="check" s={20} /></span><div style={{ fontWeight: 600, color: C.text }}>Nada para commitar</div>The tree is equal to the last commit.</div> : <>
      {[["Staged", [["qrcode.py", "src/pix", "A"], ["test_limite.py", "tests", "A"]]], ["Amendments", [["config.py", "src/pix", "M"], ["limite.py", "src/pix", "M"]]]].map(([g, rows]) => <div key={g as string}>
        <div style={{ display: "flex", alignItems: "center", height: 32, padding: "0 12px", fontSize: 11, fontWeight: 600, letterSpacing: ".04em", textTransform: "uppercase", color: C.faint }}>{g as string}<span style={{ marginLeft: 6 }}>{(rows as string[][]).length}</span><span style={{ marginLeft: "auto", display: "flex", gap: 2 }}><button type="button" className="om-ib" style={{ width: 24, height: 24 }} aria-label={g === "Staged" ? "Tirar tudo do stage" : "Pôr tudo no stage"}><I n={g === "Staged" ? "minus" : "plus"} s={13} /></button></span></div>
        {(rows as string[][]).map(([n, p, k]) => <div key={n} onClick={(e) => { e.stopPropagation(); setSel(n); }} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto 18px", alignItems: "center", gap: 6, height: 30, padding: "0 12px", cursor: "pointer", background: sel === n ? C.raised : "transparent", fontSize: 12.5 }}><span className="om-ell"><span style={{ fontFamily: mono }}>{n}</span> <span style={{ color: C.faint, fontSize: 11.5 }}>{p}</span></span><span /><Letter k={k} /></div>)}
      </div>)}
    </>}
    <div style={{ marginTop: "auto", borderTop: "1px solid " + C.line }}>
      <div style={{ height: 32, display: "flex", alignItems: "center", padding: "0 12px", fontSize: 11, fontWeight: 600, letterSpacing: ".04em", textTransform: "uppercase", color: C.faint }}>Commits</div>
      {[["b689c54", "#33 TASK-1: Validar", "2 hours ago"], ["4be01a2", "#31 orch: spec inicial", "ontem"]].map(([s, m, h]) => <div key={s} style={{ display: "grid", gridTemplateColumns: "62px minmax(0,1fr) auto", alignItems: "center", gap: 6, height: 30, padding: "0 12px", fontSize: 12.5 }}><span style={{ fontFamily: mono, color: C.text2 }}>{s}</span><span className="om-ell">{m}</span><span style={{ fontSize: 11.5, color: C.faint }}>{h}</span></div>)}
    </div>
  </> : <>
    <div style={{ padding: 10, borderBottom: "1px solid " + C.line }}><QuickFilter label="Buscar ou filtrar arquivos" title="Mostrar" grow options={[{ k: "todos", label: "Todos" }, { k: "alterados", label: "Only changed" }, { k: "novos", label: "Just new" }]} /></div>
    <Tree mono={mono} sel={file} onSel={(f) => { setSel(f); if (scn !== "arquivo") setScn("arquivo"); }} />
  </>;
  const viewer = scn === "loading" ? <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>{[80, 60, 90, 40, 70, 55].map((w, i) => <Skel key={i} h={14} w={w + "%"} />)}</div>
    : scn === "erro" ? <div style={{ padding: 16 }}><ErrBox title="Couldn't read src/pix/limit. py" text="O arquivo mudou de nome ou saiu do projeto. Atualize a lista." onRetry={() => setScn("arquivo")} /></div>
    : scn === "binario" ? <div style={{ padding: 16 }}><Empty icon="file" title="Binary File" text="Soon. png is not text. Fechar Open in the editor or system Fechar."><Btn k="outline" icon="ext" onClick={() => say("Abre no editor")}>Abrir no editor</Btn></Empty></div>
    : git ? <div style={{ padding: 16 }}>{scn === "limpo" ? <Empty icon="commit" title="Choose a change or commit" text="The diff appears here, as in the VS Code version control." /> : <DiffView mono={mono} file={"src/pix/" + (sel === "test_limite.py" ? "limite.py" : sel)} lines={DIFF} />}</div>
    : scn === "md" ? <div style={{ padding: "20px 28px", fontSize: 14, color: C.text2, lineHeight: 1.6 }}><h3 style={{ margin: "0 0 6px", fontSize: 20, color: C.text }}>orch-demo</h3><p style={{ margin: "0 0 10px" }}>Example payment service for orchid flow. Python 3, pytest tests on unit suite.py and it suite.py.</p><b style={{ color: C.text }}>Arquitetura</b><ul style={{ margin: "4px 0 10px", paddingLeft: 20 }}><li>src/app.py exposes API</li><li>src/pix/ concentrates Pix domain</li></ul><b style={{ color: C.text }}>Conventions</b><ul style={{ margin: "4px 0", paddingLeft: 20 }}><li>Business rule in the service, never in the controller</li></ul></div>
    : <CodeView mono={mono} lines={CODE} />;
  return <div>
    <style>{CSS + PJ_CSS + SX}</style>
    <Switcher<FlScn> note="Tree, folder names and the b689c54 commit come from the orchid; src/pix content is illustrative." value={scn} onChange={setScn} options={[{ value: "arquivo", label: "Source File" }, { value: "md", label: "Markdown em leitura" }, { value: "git", label: "Git with changes" }, { value: "limpo", label: "Git limpo" }, { value: "binario", label: "Binary flecha" }, { value: "loading", label: "Carregando" }, { value: "erro", label: "Erro" }]} />
    <ProjShell rail={3} mono={mono} say={say} toast={toast} waiting={2} bleed>
      <div style={{ display: "flex", flex: 1, minHeight: 640 }}>
        <Pane w={290} style={{ background: C.rail + "80" }}>
          <PaneHead><Seg<string> label="Arquivos e Git" value={git ? "git" : "files"} onChange={(v) => setScn(v === "git" ? "git" : "arquivo")} options={[{ v: "files", l: "Arquivos", icon: "tree" }, { v: "git", l: "Git", icon: "branch", n: 4, tone: "agent" }]} /><span style={{ flex: 1 }} /><button type="button" className="om-ib" aria-label="Atualizar" onClick={() => say("Atualiza a lista")}><I n="refresh" s={15} /></button></PaneHead>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>{left}</div>
        </Pane>
        <Pane style={{ borderRight: 0 }}>
          <PaneHead><I n="file" s={15} /><span className="om-ell" style={{ fontFamily: mono, fontSize: 12.5 }}>{git ? "Differences" : (scn === "md" ? "" : "src/pix/") + file}</span>{!git && scn === "arquivo" && <Pill t="agent" noDot>alterado</Pill>}<span style={{ flex: 1 }} />{scn === "md" && <Seg<string> label="Como mostrar" value="leitura" onChange={() => say("Show markdown code")} options={[{ v: "leitura", l: "Leitura" }, { v: "codigo", l: "Code" }]} />}<button type="button" className="om-ib" aria-label="Copiar caminho" onClick={() => say("Caminho copiado")}><I n="copy" s={15} /></button><Btn k="outline" icon="ext" onClick={() => say("Abre no editor")}>Abrir no editor</Btn></PaneHead>
          {viewer}
        </Pane>
      </div>
    </ProjShell>
  </div>;
}
type SsScn = "conversa" | "trabalhando" | "nova" | "loading";
function SessionsMockup() {
  const theme = useGrokTheme(); const mono = theme.font.mono;
  const [scn, setScn] = useState<SsScn>("conversa");
  const [toast, say] = useToast();
  const work = scn === "trabalhando";
  const S = [["SESSION-3", "Renomear Saldo para Balance", "you \u00b7 there is 2 h", work ? "agent" : "neutral"], ["SESSION-2", "Extract validation", "Ana Dev · ontem", "neutral"], ["SESSION-1", "Ajusta o card 33: nomes no Pix", "você · 10/12", "neutral"]];
  return <div>
    <style>{CSS + PJ_CSS + SX}</style>
    <Switcher<SsScn> note="Sessions are conversations with Claude Code out of a card. The titles are illustrative.u\u00edno" value={scn} onChange={setScn} options={[{ value: "conversa", label: "Conversa aberta" }, { value: "trabalhando", label: "Agente trabalhando" }, { value: "nova", label: "New session" }, { value: "loading", label: "Carregando" }]} />
    <ProjShell rail={4} mono={mono} say={say} toast={toast} waiting={2} agents={work ? 1 : 0} bleed>
      <div style={{ display: "flex", flex: 1, minHeight: 640 }}>
        <Pane w={260} style={{ background: C.rail + "80" }}>
          <PaneHead><b style={{ flex: 1 }}>Sessions</b><Btn k="primary" icon="plus" onClick={() => setScn("nova")}>Nova</Btn></PaneHead>
          <div style={{ padding: "8px 6px", display: "flex", flexDirection: "column", gap: 2 }}>
            <div style={{ padding: "4px 8px", ...lab }}>Recentes</div>
            {scn === "loading" ? [1, 2, 3].map((k) => <div key={k} style={{ padding: 6 }}><Skel h={44} /></div>) : S.map(([id, t, w, tone], i) => <div key={id} onClick={(e) => { e.stopPropagation(); setScn("conversa"); }} style={{ height: 60, display: "grid", gridTemplateColumns: "minmax(0,1fr) 10px", alignItems: "center", gap: 8, padding: "0 10px", borderRadius: 10, cursor: "pointer", background: i === 0 && scn !== "nova" ? C.raised : "transparent", boxShadow: i === 0 && scn !== "nova" ? "inset 3px 0 0 " + C.violet : "none" }}><span style={{ minWidth: 0 }}><span style={{ display: "block", fontFamily: mono, fontSize: 11.5, color: C.faint }}>{id}</span><span className="om-ell" style={{ display: "block", fontSize: 13.5, fontWeight: 600 }}>{t}</span><span style={{ fontSize: 11.5, color: C.faint }}>{w}</span></span>{tone === "agent" ? <span className="om-pulse" style={{ width: 8, height: 8, borderRadius: 4, background: C.agent }} /> : <span />}</div>)}
          </div>
        </Pane>
        {scn === "nova" ? <div style={{ flex: 1, padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
          <PageHead title="New session" sub="A chat with the agent to change the code off a card." />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 12 }}>{[["tree", "Navegue e cite", "Open any file on the left. Quote a file or click on the line numbers to name just one snippet."], ["chat", "Ask for change", "O agente edita os arquivos; o que mudou aparece na aba Git, com o diff."], ["commit", "Commite quando estiver bom", "The message already comes with #SESSION-4 for tracking."]].map(([ic, t, d], i) => <div key={t} style={{ ...panel, padding: 16, height: 150, display: "flex", flexDirection: "column", gap: 8 }}><span style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ width: 28, height: 28, borderRadius: 8, display: "grid", placeItems: "center", background: C.raised, color: C.text2 }}><I n={ic} s={15} /></span><span style={{ fontFamily: mono, fontSize: 12, color: C.faint }}>{i + 1}</span></span><b>{t}</b><span style={{ fontSize: 12.5, color: C.muted }}>{d}</span></div>)}</div>
          <div style={{ ...lab }}>Exemplos</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>{["Rename class Balance to Balance in portfolio module", "Extracts the validation of the extract for its own method, with test"].map((x) => <button key={x} type="button" onClick={(e) => { e.stopPropagation(); say("Usa o exemplo"); }} style={{ height: 44, textAlign: "left", padding: "0 14px", borderRadius: 12, border: "1px solid " + C.line2, background: C.rail, fontSize: 13.5, display: "flex", alignItems: "center", gap: 10 }}><I n="sparkle" s={14} c={C.text2} />{x}</button>)}</div>
          <div style={{ display: "flex", gap: 8, marginTop: "auto" }}><textarea className="om-ctl" placeholder="O que deve mudar? (⌘↵ envia)" style={{ flex: 1, minHeight: 60 }} /><Btn k="primary" icon="send" h={60} onClick={() => setScn("trabalhando")}>Start</Btn></div>
        </div> : <>
          <Pane cls="rs-hide">
            <PaneHead><Seg<string> label="Arquivos e Git" value="files" onChange={() => say("Abre a aba Git")} options={[{ v: "files", l: "Arquivos", icon: "tree" }, { v: "git", l: "Git", icon: "branch", n: work ? 1 : 2, tone: "agent" }]} /><span className="om-ell" style={{ fontFamily: mono, fontSize: 12.5, color: C.muted, marginLeft: 6 }}>src/pix/limite.py</span><span style={{ flex: 1 }} /><Btn k="outline" icon="chat" onClick={() => say("Cita as linhas 7–10 no chat")}>Citar no chat</Btn></PaneHead>
            {scn === "loading" ? <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>{[70, 50, 85, 40].map((w, i) => <Skel key={i} h={14} w={w + "%"} />)}</div> : <CodeView mono={mono} lines={CODE} hl={[7, 10]} />}
          </Pane>
          <Pane w={380} cls="rs-grow" style={{ borderRight: 0, background: C.panel2 + "aa" }}>
            <PaneHead><I n="chat" s={15} /><span style={{ flex: 1, minWidth: 0 }}><b style={{ display: "block", fontSize: 13.5 }}>SESSION-3 · Renomear Saldo para Balance</b><span style={{ fontSize: 11.5, color: C.faint }}>aberta por você · Sonnet</span></span><Btn k="ghost" icon="x" title="Close session" onClick={() => say("Encerra; a conversa fica guardada")} /></PaneHead>
            <div style={{ flex: 1, padding: 14, display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ alignSelf: "flex-end", maxWidth: "88%", background: C.raised, border: "1px solid " + C.line2, borderRadius: "12px 12px 4px 12px", padding: "8px 12px", fontSize: 13 }}>Nas linhas 7–10 de <span style={{ fontFamily: mono, color: C.text2 }}>limite.py</span>: troque Saldo por Balance aqui e nos testes.</div>
              <div style={{ fontSize: 13, color: C.text2 }}>I, I switched it into three files and the tests pass. D, the diff is in the Git tab.<div style={{ display: "flex", gap: 6, marginTop: 8 }}>{["limite.py", "config.py"].map((f) => <Pill key={f} t="neutral" noDot>{f} <span style={{ color: C.okInk }}>+4</span> <span style={{ color: "#fca5a5" }}>−4</span></Pill>)}</div></div>
              {work ? <div style={{ fontSize: 13, color: C.agentInk, display: "flex", alignItems: "center", gap: 8 }}><span className="om-pulse" style={{ width: 8, height: 8, borderRadius: 4, background: C.agent }} />The agent is working...</div>
                : <div style={{ ...panel, borderColor: "#f5a52455", borderRadius: 12, padding: "10px 12px", display: "flex", alignItems: "center", gap: 10 }}><I n="commit" s={16} c={C.youInk} /><span style={{ flex: 1, fontSize: 12.5 }}>2 arquivos esperam o seu commit</span><Btn k="you" onClick={() => say("Vai para o commit")}>Ir para o commit</Btn></div>}
            </div>
            <div style={{ padding: 12, borderTop: "1px solid " + C.line, display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", gap: 6 }}><Pill t="violet" noDot>limite.py:7–10 ×</Pill></div>
              <textarea className="om-ctl" placeholder="Ask for a change. Quote files by code on the left (" style={{ minHeight: 60 }} />
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>{work && <Btn k="danger" icon="stop">Parar</Btn>}<Btn k="primary" icon="send" disabled={work}>Enviar</Btn></div>
            </div>
          </Pane>
        </>}
      </div>
    </ProjShell>
  </div>;
}
type KnScn = "sugestoes" | "gerando" | "regras" | "vazio" | "adr" | "regra" | "gerar" | "loading";
function KnowledgeMockup() {
  const theme = useGrokTheme(); const mono = theme.font.mono;
  const [scn, setScn] = useState<KnScn>("sugestoes");
  const [toast, say] = useToast();
  const tab = scn === "regras" ? "regras" : "adrs";
  const ADRS: [string, string, string, Tone, string, string][] = [["ADR-001", "Validate Pix limit in service", "de card 33 · DECISION-1", "ok", "aceito", "all session"], ["ADR-002", "Valores em centavos, como inteiros", "escrito por Ana Dev", "ok", "aceito", "src/**"], ["ADR-000", "Validar o limite no controller", "replaced by ADR-\u00edlia", "neutral", "replaced", "—"]];
  const RULES: [string, string, string][] = [["Do not touch src/wallet/", "The module is legacy; changes with own card only", "src/wallet/**"], ["Testes com pytest e nomes em português", "test <rule> <scenario>", "tests/**"], ["Nunca logar a chave Pix", "Use mascarar_chave() em qualquer log", "all session"]];
  return <div>
    <style>{CSS + PJ_CSS + SX}</style>
    <Switcher<KnScn> note="ADR-001 comes from DECISION-1 marked [ADR] in card 33 of the orchid; the rest is illustrative." value={scn} onChange={setScn} options={[{ value: "sugestoes", label: "With suggestions" }, { value: "gerando", label: "Agente gerando" }, { value: "regras", label: "Regras" }, { value: "vazio", label: "Vazio" }, { value: "adr", label: "Novo ADR" }, { value: "regra", label: "Nova regra" }, { value: "gerar", label: "Gerar com o agente" }, { value: "loading", label: "Carregando" }]} />
    <ProjShell rail={5} mono={mono} say={say} toast={toast} waiting={2} agents={scn === "gerando" ? 1 : 0}
      overlay={scn === "regra" ? <Dialog title="Nova regra" sub="Vale para todos os cards deste projeto" icon="book" w={560} onClose={() => setScn("regras")} foot={<><Btn k="outline" onClick={() => setScn("regras")}>Cancelar</Btn><Btn k="primary" icon="check" onClick={() => { setScn("regras"); say("Regra criada no CLAUDE.md"); }}>Criar</Btn></>}>
        <Field label="Regra" hint="Uma frase, no imperativo. Vai para o CLAUDE.md do projeto, no git."><input className="om-ctl" defaultValue="Nunca chame o gateway Pix fora de src/pix/gateway.py" /></Field>
        <Field label="Por quê"><input className="om-ctl" placeholder="What goes wrong if it doesn't escrito" /></Field>
      </Dialog>
      : scn === "gerar" ? <Dialog title="Generate with the agent" sub="Reading code and delivered cards" icon="sparkle" w={560} onClose={() => setScn("sugestoes")} foot={<><Btn k="outline" onClick={() => setScn("sugestoes")}>Cancel</Btn><Btn k="primary" icon="play" onClick={() => setScn("gerando")}>Start</Btn></>}>
        <div style={{ fontSize: 13.5, color: C.muted }}>It takes a few minutes and uses the model set up for the skill knowledge. The suggestions appear as he writes; nothing enters the project without you accepting.</div>
        <Field label="Foco (opcional)" hint="Uma pasta ou um assunto. Vazio: o projeto inteiro."><input className="om-ctl" placeholder="src/pix ou pagamentos" /></Field>
      </Dialog>
      : scn === "adr" ? <Dialog title="New ADR" sub="Question 2 of 4" icon="scale" w={600} onClose={() => setScn("sugestoes")} foot={<><Btn k="outline" onClick={() => say("Back")}>Back</Btn><Btn k="primary" iconRight="arrow" onClick={() => say("Next question")}>Next</Btn></>}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 4 }}>{[1, 2, 3, 4].map((k) => <span key={k} style={{ height: 4, borderRadius: 2, background: k <= 2 ? C.violet : C.line2 }} />)}</div>
        <div style={{ fontSize: 17, fontWeight: 650 }}>Este ADR substitui outro?</div>
        <div style={{ fontSize: 13, color: C.muted }}>The old one is marked as replaced and points to this; the history continues.</div>
        {["No, it's a new decision.", "ADR-001 \u00b7 Validate Pix limit in service", "ADR-002 · Valores em centavos, como inteiros"].map((o, i) => <button key={o} type="button" style={{ height: 48, textAlign: "left", padding: "0 14px", borderRadius: 12, border: "1px solid " + (i === 0 ? C.violet : C.line2), background: i === 0 ? C.raised : C.rail, fontSize: 13.5 }}>{o}</button>)}
      </Dialog> : undefined}>
      <PageHead title="Project knowledge" sub="O que vale para todos os cards, nos arquivos que o Claude Code carrega sozinho. O agente sugere; você aceita, escreve ou remove.">
        <Btn k="outline" icon="sparkle" h={36} onClick={() => setScn("gerando")}>Gerar com o agente</Btn><Btn k="primary" icon="plus" h={36} onClick={() => setScn("adr")}>Novo</Btn>
      </PageHead>
      {scn === "loading" ? <><Skel h={36} w={360} /><Skel h={200} r={16} /><Skel h={200} r={16} /></> : scn === "vazio" ? <Empty icon="book" title="Nada aqui ainda" text="Write the first in New or ask the agent to suggest from the code and cards delivered."><Btn k="outline" icon="sparkle" onClick={() => setScn("gerando")}>Gerar com o agente</Btn><Btn k="primary" icon="plus" onClick={() => setScn("adr")}>Novo</Btn></Empty> : <>
        <Seg<string> label="Tipo" value={tab} onChange={(v) => setScn(v === "regras" ? "regras" : "sugestoes")} options={[{ v: "adrs", l: "ADRs", icon: "scale", n: 3 }, { v: "regras", l: "Regras", icon: "checks", n: 3 }, { v: "memorias", l: "Memories", icon: "bulb", n: 2 }]} />
        {scn === "gerando" && <div style={{ ...panel, borderColor: "#60a5fa50", padding: "12px 16px", display: "flex", alignItems: "center", gap: 12, minHeight: 64 }}><span className="om-pulse" style={{ width: 10, height: 10, borderRadius: 5, background: C.agent }} /><div style={{ flex: 1 }}><div style={{ fontWeight: 600 }}>Agente trabalhando</div><div style={{ fontSize: 12.5, color: C.faint }}>Reading the code and the cards delivered. Nothing enters the project without you accepting it.</div></div><Btn k="danger" icon="stop" onClick={() => setScn("sugestoes")}>Parar o agente</Btn></div>}
        {(scn === "sugestoes" || scn === "gerando") && <Panel title="Agent suggestions" icon="sparkle" sub="Aceite o que fizer sentido; o resto vai para o arquivo." right={<Pill t="you">{scn === "gerando" ? "1 so far" : "2 suggestions"}</Pill>} style={{ borderColor: "#f5a52455" }} pad={0}>
          {[["ADR", "Gateway of payment behind a door", "src/pix/ chama gateway.enviar direto em 3 lugares; os testes trocam o gateway por um fake.", "src/pix/limite.py:11 · tests/test_limite.py:4"], ["Regra", "Monetary values always in pennies", "Every calculation in src/ uses int pennies; floats appear only in formatting.", "src/pix/config.py:8"]].slice(0, scn === "gerando" ? 1 : 2).map(([k, t, why, ev]) => <div key={t} style={{ display: "grid", gridTemplateColumns: "70px minmax(0,1fr) auto", alignItems: "center", gap: 12, padding: "12px 16px", borderTop: "1px solid " + C.line }}>
            <span style={{ justifySelf: "start" }}><StatusChip t="neutral" noBar>{k}</StatusChip></span>
            <span style={{ minWidth: 0 }}><b style={{ fontSize: 14 }}>{t}</b><span style={{ display: "block", fontSize: 12.5, color: C.muted }}>{why}</span><span style={{ display: "block", fontFamily: mono, fontSize: 11.5, color: C.faint }}>{ev}</span></span>
            <span style={{ display: "flex", gap: 6 }}><Btn k="ghost" onClick={() => say("Descarta")}>Descartar</Btn><Btn k="outline" icon="edit" onClick={() => say("Edita antes de aceitar")}>Editar</Btn><Btn k="you" icon="check" onClick={() => say("Aceita e grava em .orch/knowledge")}>Aceitar</Btn></span>
          </div>)}
          {scn === "gerando" && <div style={{ padding: "12px 16px", borderTop: "1px solid " + C.line }}><Skel h={44} /></div>}
        </Panel>}
        <div style={{ ...panel, overflow: "hidden" }}>
          {tab === "adrs" ? <>
            <div className="ox-th" style={{ gridTemplateColumns: "90px minmax(0,1.6fr) minmax(0,1fr) 130px 120px 76px" }}><span>ADR</span><span>Decision</span><span>Origem</span><span>Vale para</span><span>Situation</span><span /></div>
            {ADRS.map(([id, t, o, tone, s, sc]) => <div key={id} className="ox-row" style={{ gridTemplateColumns: "90px minmax(0,1.6fr) minmax(0,1fr) 130px 120px 76px" }}><span style={{ fontFamily: mono, fontSize: 12.5, color: C.faint }}>{id}</span><b className="om-ell" style={{ fontWeight: 600, color: s === "replaced" ? C.muted : C.text, textDecoration: s === "replaced" ? "line-through" : "none" }}>{t}</b><span className="om-ell" style={{ fontSize: 12.5, color: C.muted }}>{o}</span><span style={{ fontFamily: sc === "all session" ? undefined : mono, fontSize: 12.5 }}>{sc}</span><span><Pill t={tone}>{s}</Pill></span><span style={{ display: "flex", justifyContent: "flex-end" }}><button type="button" className="om-ib" aria-label="Editar"><I n="edit" s={15} /></button><button type="button" className="om-ib" aria-label="Mais"><I n="more" s={15} /></button></span></div>)}
          </> : <>
            <div className="ox-th" style={{ gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1.4fr) 150px 76px" }}><span>Regra</span><span>Como</span><span>Vale para</span><span /></div>
            {RULES.map(([t, d, sc]) => <div key={t} className="ox-row" style={{ gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1.4fr) 150px 76px" }}><b className="om-ell" style={{ fontWeight: 600 }}>{t}</b><span className="om-ell" style={{ fontSize: 12.5, color: C.muted }}>{d}</span><span style={{ fontFamily: sc === "all session" ? undefined : mono, fontSize: 12.5 }}>{sc}</span><span style={{ display: "flex", justifyContent: "flex-end" }}><button type="button" className="om-ib" aria-label="Editar"><I n="edit" s={15} /></button><button type="button" className="om-ib" aria-label="Remover"><I n="trash" s={15} /></button></span></div>)}
          </>}
        </div>
      </>}
    </ProjShell>
  </div>;
}
const OUT1 = ["~/tmp/orch-demo  card/33", "$ python3 unit_suite.py", "........................", "Ran 24 tests in 0.41s", "OK", "$ python3 it_suite.py -k pix", "test_api_bloqueia_acima_do_limite ... ok", "test_api_aceita_dentro_do_limite ... "];
const OUT2 = ["~/code/calculator  main", "$ git status -sb", "## main...origin/main", " M src/soma.py", "$ "];
function TermOut({ mono, lines, run }: { mono: string; lines: string[]; run?: boolean }) {
  return <div style={{ flex: 1, background: C.bg, fontFamily: mono, fontSize: 12.5, lineHeight: "20px", padding: "12px 16px", color: C.text2, minWidth: 0 }}>{lines.map((l, i) => <div key={i} style={{ whiteSpace: "pre", color: i === 0 ? C.text2 : l.startsWith("$") ? C.text : l === "OK" || l.endsWith(" ok") ? C.okInk : C.text2 }}>{l}{run && i === lines.length - 1 && <span className="om-pulse" style={{ display: "inline-block", width: 8, height: 15, background: C.text2, verticalAlign: "-3px", marginLeft: 2 }} />}</div>)}</div>;
}
type TmScn = "terminais" | "dividido" | "diario" | "abrir" | "fechar" | "vazio" | "loading" | "windows";
function TerminalMockup() {
  const theme = useGrokTheme(); const mono = theme.font.mono;
  const [scn, setScn] = useState<TmScn>("terminais");
  const [toast, say] = useToast();
  const journal = scn === "diario";
  const none = scn === "vazio" || scn === "windows" || scn === "loading";
  const TABS: [string, string, Tone][] = [["orch-demo", "it_suite.py", "agent"], ["calculator", "zsh", "neutral"], ["phone", "npm test", "bad"]];
  const J: [string, string, string, string, Tone, string][] = [["16:42", "orch-demo", "python3 it_suite.py -k pix", "rodando", "agent", "rodando"], ["16:41", "orch-demo", "python3 unit_suite.py", "0,4 s", "ok", "saiu 0"], ["16:30", "phone", "npm test", "12 s", "bad", "saiu 1"], ["16:12", "calculator", "git status -sb", "0,1 s", "ok", "saiu 0"], ["15:58", "orch-demo", "orch doctor", "2,3 s", "ok", "saiu 0"]];
  return <div>
    <style>{CSS + PJ_CSS + SX}</style>
    <Switcher<TmScn> note="Global terminal, off a project. Projects and commands come from this machine (orch-de humildade, calculator, phone); outputs are illustrative." value={scn} onChange={setScn} options={[{ value: "terminais", label: "Terminais" }, { value: "dividido", label: "Dividido" }, { value: "diario", label: "Journal" }, { value: "abrir", label: "Abrir em…" }, { value: "fechar", label: "Fechar rodando" }, { value: "vazio", label: "Nenhum terminal" }, { value: "loading", label: "Carregando" }, { value: "windows", label: "Windows" }]} />
    <GlobalShell rail="term" mono={mono} say={say} toast={toast} running={none ? 0 : 1}
      overlay={scn === "abrir" ? <Dialog title="Abrir um terminal em…" sub="The folder where the shell begins" icon="term" w={520} onClose={() => setScn("terminais")}>
        <QuickFilter label="Buscar ou filtrar projetos" title="Mostrar" grow options={[{ k: "todos", label: "Todos" }, { k: "abertos", label: "Com terminal aberto" }]} />
        {[["OD", "orch-demo", "~/tmp/orch-demo"], ["CA", "calculator", "~/code/calculator"], ["PH", "phone", "~/code/phone"]].map(([b, n, p], i) => <button key={n} type="button" onClick={(e) => { e.stopPropagation(); setScn("terminais"); }} style={{ display: "grid", gridTemplateColumns: "28px minmax(0,1fr) auto", alignItems: "center", gap: 10, height: 48, padding: "0 12px", borderRadius: 12, border: "1px solid " + (i === 0 ? C.violet : C.line2), background: i === 0 ? C.raised : C.rail, textAlign: "left" }}><span className="pj-badge">{b}</span><span><b style={{ display: "block", fontSize: 13.5 }}>{n}</b><span style={{ fontFamily: mono, fontSize: 11.5, color: C.faint }}>{p}</span></span>{i === 0 ? <span style={{ fontFamily: mono, fontSize: 11, color: C.faint }}>↵</span> : <span />}</button>)}
        <Btn k="outline" icon="folder" onClick={() => say("Escolhe outra pasta")}>Outra pasta…</Btn>
      </Dialog> : scn === "fechar" ? <Dialog title="Fechar o terminal?" sub="orch-demo · it_suite.py" icon="stop" iconTone="bad" w={460} onClose={() => setScn("terminais")} foot={<><Btn k="outline" onClick={() => setScn("terminais")}>Manter aberto</Btn><Btn k="danger" icon="stop" onClick={() => setScn("terminais")}>Parar e fechar</Btn></>}>
        <div style={{ fontSize: 13.5, color: C.text2 }}>O comando <span style={{ fontFamily: mono, color: C.text2 }}>python3 it_suite.py -k pix</span>It's been running for a minute. Close terminal to command; output stays in diary.</div>
      </Dialog> : undefined}>
      {scn === "windows" ? <div style={{ padding: 24 }}><Empty icon="term" title="Terminal does not run on Windows yet" text="Orch Studio uses a POSIX shell. Use the system terminal or WSL; the orchid commands work there in the same way."><Btn k="outline" icon="ext" onClick={() => say("Opens WSL documentation")}>Como usar com o WSL</Btn></Empty></div>
        : scn === "vazio" ? <div style={{ padding: 24 }}><Empty icon="term" title="Nenhum terminal aberto" text="Open a shell in a project folder. What you run stays in the diary, with the output and the output code."><Btn k="outline" icon="history" onClick={() => setScn("diario")}>View diary</Btn><Btn k="primary" icon="plus" onClick={() => setScn("abrir")}>Abrir terminal</Btn></Empty></div>
        : <>
          <div style={{ display: "flex", alignItems: "center", gap: 6, minHeight: 52, padding: "0 12px", borderBottom: "1px solid " + C.line }}>
            <Seg<string> label="Ver" value={journal ? "diario" : "term"} onChange={(v) => setScn(v === "diario" ? "diario" : "terminais")} options={[{ v: "term", l: "Terminais", icon: "term", n: 3 }, { v: "diario", l: "Journal", icon: "history" }]} />
            <span aria-hidden="true" style={{ width: 1, height: 20, background: C.line2, margin: "0 6px" }} />
            {!journal && scn !== "loading" && TABS.map(([p, c, t], i) => <span key={p} className={"pj-tab" + (i === 0 || (scn === "dividido" && i === 1) ? " pj-tab-on" : "")} style={{ height: 32 }}><span className={t === "agent" ? "om-pulse" : ""} style={{ width: 7, height: 7, borderRadius: 4, background: TONE[t].dot }} /><b style={{ fontWeight: 600 }}>{p}</b><span style={{ fontFamily: mono, fontSize: 11.5, color: C.faint }}>{c}</span><span onClick={(e) => { e.stopPropagation(); if (t === "agent") setScn("fechar"); else say("Fecha o terminal"); }} style={{ display: "grid", cursor: "pointer" }}><Ico n="x" s={12} /></span></span>)}
            {!journal && <button type="button" className="om-ib" aria-label="Novo terminal" onClick={(e) => { e.stopPropagation(); setScn("abrir"); }}><Ico n="plus" s={16} /></button>}
            <span style={{ flex: 1 }} />
            {!journal && <button type="button" className={"om-ib" + (scn === "dividido" ? " om-on" : "")} aria-label="Dividir" onClick={(e) => { e.stopPropagation(); setScn(scn === "dividido" ? "terminais" : "dividido"); }}><I n="split" s={16} c={scn === "dividido" ? "#4338ca" : undefined} /></button>}
            {journal && <QuickFilter label="Buscar ou filtrar comandos" title="Resultado" options={[{ k: "todos", label: "Todos" }, { k: "ok", label: "Saiu 0" }, { k: "falhou", label: "Falhou" }, { k: "rodando", label: "Rodando" }]} />}
          </div>
          {scn === "loading" ? <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8, flex: 1, background: C.bg }}>{[50, 70, 40, 60].map((w, i) => <Skel key={i} h={14} w={w + "%"} />)}</div>
            : journal ? <div style={{ display: "flex", flex: 1 }}>
              <div style={{ flex: 1, minWidth: 0, padding: 16 }}><div style={{ ...panel, overflow: "hidden" }}>
                <div className="ox-th" style={{ gridTemplateColumns: "64px 120px minmax(0,1fr) 80px 96px" }}><span>Hora</span><span>Projeto</span><span>Comando</span><span>Duration</span><span>Output</span></div>
                {J.map(([h, p, c, d, t, s], i) => <div key={i} className="ox-row" style={{ gridTemplateColumns: "64px 120px minmax(0,1fr) 80px 96px", background: i === 2 ? C.raised : undefined, boxShadow: i === 2 ? "inset 3px 0 0 " + C.violet : undefined }}><span style={{ fontFamily: mono, fontSize: 12.5, color: C.faint }}>{h}</span><span className="om-ell">{p}</span><span className="om-ell" style={{ fontFamily: mono, fontSize: 12.5 }}>{c}</span><span style={{ fontSize: 12.5, color: C.muted }}>{d}</span><span><Pill t={t} pulse={t === "agent"}>{s}</Pill></span></div>)}
              </div></div>
              <div className="rs-hide" style={{ flex: "0 0 340px", borderLeft: "1px solid " + C.line, background: C.panel2 + "aa", display: "flex", flexDirection: "column" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 52, padding: "0 14px", borderBottom: "1px solid " + C.line }}><b style={{ flex: 1 }}>npm test</b><Pill t="bad">saiu 1</Pill><button type="button" className="om-ib" aria-label="Fechar detalhe"><Ico n="x" s={15} /></button></div>
                <div style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10, fontSize: 12.5 }}>
                  {[["Projeto", "phone"], ["Pasta", "~/code/phone"], ["Home", "hoje, 16:30"], ["Duration", "12 s"]].map(([k, v]) => <div key={k} style={{ display: "grid", gridTemplateColumns: "80px 1fr", gap: 8 }}><span style={{ color: C.faint }}>{k}</span><span style={{ fontFamily: k === "Pasta" ? mono : undefined }}>{v}</span></div>)}
                  <div style={{ fontFamily: mono, fontSize: 12, lineHeight: "19px", background: C.bg, border: "1px solid " + C.line, borderRadius: 10, padding: 10, whiteSpace: "pre", overflow: "hidden" }}>{"FAIL  src/dial.test.ts\n  ✕ formata DDD (4 ms)\nTests: 1 failed, 31 passed"}</div>
                  <div style={{ display: "flex", gap: 6 }}><Btn k="outline" icon="copy" onClick={() => say("Copy the exit")}>Copy Output</Btn><Btn k="outline" icon="refresh" onClick={() => say("Roda de novo num terminal")}>Rodar de novo</Btn></div>
                </div>
              </div>
            </div>
            : <div style={{ display: "flex", flex: 1 }}><TermOut mono={mono} lines={OUT1} run />{scn === "dividido" && <><span style={{ width: 1, background: C.line2 }} /><TermOut mono={mono} lines={OUT2} run /></>}</div>}
        </>}
    </GlobalShell>
  </div>;
}
type NfScn = "movido" | "link" | "procurando";
function NotFoundMockup() {
  const theme = useGrokTheme(); const mono = theme.font.mono;
  const [scn, setScn] = useState<NfScn>("movido");
  const [toast, say] = useToast();
  return <div>
    <style>{CSS + PJ_CSS + SX}</style>
    <Switcher<NfScn> note="Today is the Empty of App.tsx, with a link to Projects. The namebre payments is illustrative." value={scn} onChange={setScn} options={[{ value: "movido", label: "Pasta movida" }, { value: "link", label: "Link quebrado" }, { value: "procurando", label: "Procurando" }]} />
    <GlobalShell rail="" mono={mono} say={say} toast={toast}>
      <div style={{ flex: 1, display: "grid", placeItems: "center", padding: 24 }}>
        <div style={{ ...panel, width: "min(560px,100%)", padding: 28, display: "flex", flexDirection: "column", alignItems: "center", gap: 14, textAlign: "center" }}>
          <span style={{ width: 56, height: 56, borderRadius: 16, display: "grid", placeItems: "center", background: scn === "procurando" ? "#60a5fa1f" : C.raised, border: "1px solid " + (scn === "procurando" ? "#60a5fa50" : C.line2), color: scn === "procurando" ? C.agentInk : C.muted }}><I n={scn === "procurando" ? "search" : "folderx"} s={26} /></span>
          <div style={{ fontSize: 20, fontWeight: 700 }}>{scn === "link" ? "This address does not lead to any project" : scn === "procurando" ? "Procurando pagamentos…" : "Can't find the paybook"}</div>
          <div style={{ fontSize: 13.5, color: C.muted, maxWidth: 440 }}>{scn === "link" ? "The link may be from another machine or from a project that has left the list. Open one of your projects:" : scn === "procurando" ? "Looking at neighboring folders by source git repository." : <>O projeto estava em <span style={{ fontFamily: mono, color: C.text2 }}>~/code/pagamentos</span>. The folder may have been moved, renamed or deleted. Cards stay in the repository; nothing is lost.</>}</div>
          {scn === "movido" && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}><Btn k="ghost" onClick={() => say("Tira pagamentos da lista")}>Tirar da lista</Btn><Btn k="outline" icon="folder" onClick={() => say("Volta aos projetos")}>Voltar aos projetos</Btn><Btn k="primary" icon="search" onClick={() => setScn("procurando")}>Localizar a pasta…</Btn></div>}
          {scn === "procurando" && <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 8 }}><Skel h={48} r={12} /><Skel h={48} r={12} /><div><Btn k="outline" onClick={() => setScn("movido")}>Cancelar</Btn></div></div>}
          {scn === "link" && <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 8 }}>{[["OD", "orch-demo", "4 cards · 2 esperam você"], ["CA", "calculator", "sem cards abertos"], ["PH", "phone", "1 card"]].map(([b, n, d]) => <button key={n} type="button" onClick={(e) => { e.stopPropagation(); say("Abre " + n); }} style={{ display: "grid", gridTemplateColumns: "28px minmax(0,1fr) 16px", alignItems: "center", gap: 10, height: 48, padding: "0 12px", borderRadius: 12, border: "1px solid " + C.line2, background: C.rail, textAlign: "left" }}><span className="pj-badge">{b}</span><span><b style={{ fontSize: 13.5 }}>{n}</b> <span style={{ fontSize: 12, color: d.includes("esperam") ? C.youInk : C.faint }}>· {d}</span></span><span style={{ transform: "rotate(-90deg)", display: "grid", color: C.faint }}><Ico n="chevdown" s={14} /></span></button>)}</div>}
        </div>
      </div>
    </GlobalShell>
  </div>;
}

// ---------------------------------------------------------------- Unified proposal: new screens, foundations, and navigation ---------------------------------------------------------------- –
type NtScn = "todas" | "naolidas" | "voce" | "projeto" | "popover" | "vazio" | "loading";
function NotificationsMockup() {
  const theme = useGrokTheme(); const mono = theme.font.mono;
  const [scn, setScn] = useState<NtScn>("todas");
  const [toast, say] = useToast();
  const [list, setList] = useState<Notif[]>(NOTIFS);
  const f: "todas" | "naolidas" | "voce" = scn === "naolidas" || scn === "voce" ? scn : "todas";
  const g: "data" | "projeto" = scn === "projeto" ? "projeto" : "data";
  const all = scn === "vazio" ? [] : list;
  const shown = all.filter((n) => (f === "naolidas" ? n.unread : f === "voce" ? n.kind === "you" : true));
  const groups: [string, Notif[]][] = [];
  for (const n of shown) { const k = g === "data" ? n.day : n.proj; const gi = groups.find((x) => x[0] === k); if (gi) gi[1].push(n); else groups.push([k, [n]]); }
  const unread = all.filter((n) => n.unread).length;
  const read = (id: string) => setList(list.map((x) => (x.id === id ? { ...x, unread: false } : x)));
  return <div>
    <style>{CSS + PJ_CSS + SX}</style>
    <Switcher<NtScn> note="The full screen opens by View all, in the bell popover. The guys follow what the app warns today (pending decisions and stopped cards par\u00e1bola); Delivered is a proposal." value={scn} onChange={(v) => { setScn(v); setList(NOTIFS); }}
      options={[{ value: "todas", label: "Todas" }, { value: "naolidas", label: "Unread" }, { value: "voce", label: "Needs you" }, { value: "projeto", label: "Agrupadas por projeto" }, { value: "popover", label: "Popover do sino" }, { value: "vazio", label: "Vazio" }, { value: "loading", label: "Carregando" }]} />
    <GlobalShell key={scn === "popover" ? "pop" : "page"} initialTop={scn === "popover" ? "bell" : ""} rail="" mono={mono} say={say} toast={toast} running={1}>
      <div style={{ padding: "22px 24px 26px", display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
        <PageHead title="Notifications" sub="O que os agentes pedem de você e o que parou, em todos os projetos.">
          <Button icon="checkall" disabled={unread === 0} onClick={() => { setList(list.map((n) => ({ ...n, unread: false }))); say("Todas marcadas como lidas"); }}>Marcar todas como lidas</Button>
        </PageHead>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <SegGroup<"todas" | "naolidas" | "voce"> label="Mostrar" value={f} onChange={(k) => setScn(k === "todas" ? (g === "projeto" ? "projeto" : "todas") : k)} items={[{ k: "todas", label: "Todas", count: all.length }, { k: "naolidas", label: "Unread", count: unread }, { k: "voce", label: "Needs you", count: all.filter((n) => n.kind === "you").length, bar: "#f5a524" }]} />
          <span style={{ marginLeft: "auto" }} />
          <SegGroup<"data" | "projeto"> label="Agrupar por" value={g} onChange={(k) => setScn(k === "projeto" ? "projeto" : "todas")} items={[{ k: "data", label: "Data", icon: <I n="calendar" s={14} /> }, { k: "projeto", label: "Projeto", icon: <I n="folder" s={14} /> }]} />
        </div>
        {scn === "loading" ? <><Skeleton h={18} w={120} /><Skeleton h={220} r={16} /><Skeleton h={18} w={120} /><Skeleton h={140} r={16} /></>
          : shown.length === 0 ? <EmptyState icon="inbox" title={scn === "vazio" ? "Tudo em dia" : "Nada neste filtro"} text={scn === "vazio" ? "No decision waiting for you. When an agent needs you or a card stops, it shows up here and on the bell." : "Change the filter to see the other notifications."}>{scn !== "vazio" && <Button onClick={() => setScn("todas")}>Ver todas</Button>}</EmptyState>
          : groups.map(([k, ns]) => <section key={k} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, height: 24 }}>{g === "projeto" && <I n="folder" s={14} c={C.muted} />}<b style={{ fontSize: 12.5, fontWeight: 650, color: C.text2 }}>{k}</b><Count n={ns.length} /></div>
            <div style={{ ...panel, padding: 6, display: "flex", flexDirection: "column", gap: 2 }}>{ns.map((n) => <NotifRow key={n.id} n={n} mono={mono} onRead={() => read(n.id)} onOpen={() => { read(n.id); say("Abre o card " + (n.card || "") + " em " + n.proj); }} />)}</div>
          </section>)}
      </div>
    </GlobalShell>
  </div>;
}

type CxScn = "offline" | "reconectando" | "chave" | "sembuild" | "carregando";
function ConnectionMockup() {
  const theme = useGrokTheme(); const mono = theme.font.mono;
  const [scn, setScn] = useState<CxScn>("offline");
  const [toast, say] = useToast();
  const full = (icon: string, tone: Tone, title: string, text: string, cmd: string, actions: ReactNode) => <div className="om" style={{ position: "relative", background: "radial-gradient(60% 45% at 50% -10%, #8b7bff26, transparent)," + C.bg, color: C.text, border: "1px solid " + C.line, borderRadius: 18, minHeight: 560, display: "grid", placeItems: "center", padding: 24, colorScheme: "dark", fontSize: 14, lineHeight: 1.5 }}>
    <div style={{ width: "100%", maxWidth: 520, display: "flex", flexDirection: "column", alignItems: "center", gap: 14, textAlign: "center" }}>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}><OrchMark size={44} /><img src={LOGO} alt="Orch Studio" style={{ height: 20, width: "auto", maxWidth: "none" }} /></span>
      <span style={{ width: 44, height: 44, borderRadius: 12, display: "grid", placeItems: "center", background: TONE[tone].bg, border: "1px solid " + TONE[tone].bd, color: TONE[tone].ink }}><I n={icon} s={22} /></span>
      <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>{title}</h2>
      <div style={{ color: C.muted, fontSize: 13.5, maxWidth: 440 }}>{text}</div>
      <div style={{ width: "100%", boxSizing: "border-box", display: "flex", alignItems: "center", gap: 8, padding: "8px 8px 8px 14px", borderRadius: 12, background: C.rail, border: "1px solid " + C.line, fontFamily: mono, fontSize: 12.5, textAlign: "left" }}><span style={{ color: C.faint }}>$</span><span className="om-ell" style={{ flex: 1 }}>{cmd}</span><IconButton icon="copy" label="Copiar o comando" size={32} onClick={() => say("Comando copiado")} /></div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>{actions}</div>
    </div>
    <Toast text={toast} />
  </div>;
  return <div>
    <style>{CSS + PJ_CSS + SX}</style>
    <Switcher<CxScn> note="Today the app only writes offline in the status bar, shows a page in English when the build is missing and returns 403 when the key changes. The proposal gives each case a screen or a warning." value={scn} onChange={setScn}
      options={[{ value: "offline", label: "No Connection" }, { value: "reconectando", label: "Reconectando" }, { value: "chave", label: "Invalid key" }, { value: "sembuild", label: "App sem build" }, { value: "carregando", label: "Loading projects" }]} />
    {scn === "chave" ? full("lock", "bad", "The key to this session is no longer valid", "The orchid serves has been restarted and generated a new key. Open the link he showed in the terminal: Only the opener has this link.", "orch serve", <><Button v="primary" icon="refresh" onClick={() => say("Tenta de novo com a chave salva")}>Tentar de novo</Button><Button icon="help" onClick={() => say("Abre a ajuda: como achar o link")}>Where's the link?</Button></>)
      : scn === "sembuild" ? full("alert", "bad", "The app is not compiled in this installation", "The orchid serves is running, but did not find the interfacePREK. Compile the app on web/ and reinstall the orPRE.", "cd web && npm ci && npm run build", <Button icon="book" onClick={() => say("Opens installation documentation")}>View Installation</Button>)
      : <GlobalShell rail="proj" mono={mono} say={say} toast={toast}>
        <div style={{ padding: "22px 24px 26px", display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          {scn === "offline" && <ActionBar t="bad" icon="wifioff" msg="No connection to the orchid serves" sub="What's on the screen may be out of date. New trial in 5 s; status bar shows offline."><Btn k="primary" icon="refresh" onClick={() => setScn("reconectando")}>Tentar agora</Btn></ActionBar>}
          {scn === "reconectando" && <ActionBar t="agent" icon="refresh" msg="Reconectando ao orch serve…" sub="Tentativa 2 de 5. Os dados voltam a atualizar sozinhos." />}
          <PageHead title="Projects" eyebrow="domingo, 13 de dezembro" sub={scn === "carregando" ? "Loading projects of this machine..." : "3 projects \u00b7 data from last update, 01:42"} />
          <div className="rs-4" style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 12 }}>{[1, 2, 3, 4].map((k) => <Skeleton key={k} h={112} r={16} />)}</div>
          <div className="rs-b" style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 12, opacity: scn === "carregando" ? 1 : 0.55 }}>{[1, 2, 3].map((k) => <Skeleton key={k} h={220} r={16} />)}</div>
        </div>
      </GlobalShell>}
  </div>;
}

// Top bar: the proposed pattern, with states.
type TbScn = "semnotif" | "comnotif" | "doctor" | "foco" | "sino" | "conta";
function TopBarSpec() {
  const theme = useGrokTheme(); const mono = theme.font.mono;
  const [scn, setScn] = useState<TbScn>("comnotif");
  const [toast, say] = useToast();
  const [open, setOpen] = useState<TopOpen>("");
  useEffect(() => { setOpen(scn === "sino" ? "bell" : scn === "conta" ? "acct" : ""); }, [scn]);
  const quiet = useMemo(() => NOTIFS.map((n) => ({ ...n, unread: false })), []);
  return <div>
    <style>{CSS + TB_CSS + DS_CSS + LG_CSS + SG_CSS + FF_CSS + PC_CSS + DOC_CSS}</style>
    <Switcher<TbScn> note="Proposal for new approval. Pass the mouse to see the name and shortcut; Tab shows the focus ring." value={scn} onChange={setScn}
      options={[{ value: "semnotif", label: "No notifications" }, { value: "comnotif", label: "With notifications" }, { value: "doctor", label: "Doctor com aviso" }, { value: "foco", label: "Foco pelo teclado" }, { value: "sino", label: "Popover do sino" }, { value: "conta", label: "Menu da conta" }]} />
    <div className="om" onClick={() => setOpen("")} style={{ position: "relative", background: C.bg, color: C.text, border: "1px solid " + C.line, borderRadius: 18, minHeight: 470, colorScheme: "dark", fontSize: 14, lineHeight: 1.5 }}>
      <TopBar key={scn} mono={mono} say={say} open={open} onOpen={setOpen} project="orch-demo" badge="OD" demo={scn === "foco"} doctor={scn === "doctor" ? "setup" : "ok"} notifs={scn === "semnotif" ? quiet : NOTIFS} />
      <div style={{ padding: 24, display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(210px,1fr))", gap: 12 }}>
        {([["Doctor", "Point of 8 px: green in day; Amber number with warnings; red when block. Open popover.", "G D"], ["Notifications", "Number when something awaits you (red if there is error), neutral point only with half-read warnings, nothing when it is up to date. Opens popover; Seeing all leads to the screen.", "G N"], ["Settings", "No badge. Opens the Settings dialog directly.", "⌘ ,"], ["Conta", "Avatar de 32 px no alvo de 36. Abre o menu: Perfil, Settings, Tema e Sign out.", "G P"]] as [string, string, string][]).map(([t, d, k]) => <div key={t} style={{ ...panel, padding: 14, display: "flex", flexDirection: "column", gap: 6 }}><div style={{ display: "flex", alignItems: "center", gap: 8 }}><b style={{ flex: 1 }}>{t}</b><Kbd>{k}</Kbd></div><span style={{ fontSize: 12.5, color: C.muted }}>{d}</span></div>)}
      </div>
      <Toast text={toast} />
    </div>
  </div>;
}

// Component catalogue (each example uses the same component of the screens).
function CatRow({ name, desc, children }: { name: string; desc: string; children: ReactNode }) {
  return <div className="cat-row" style={{ display: "grid", gridTemplateColumns: "220px minmax(0,1fr)", gap: 16, padding: "16px 18px", borderTop: "1px solid " + C.line, alignItems: "start" }}>
    <div style={{ minWidth: 0 }}><code style={{ fontSize: 13, fontWeight: 650, color: C.text }}>{name}</code><div style={{ fontSize: 12.5, color: C.faint, marginTop: 2 }}>{desc}</div></div>
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, minWidth: 0 }}>{children}</div>
  </div>;
}
function Cap({ children }: { children: ReactNode }) { return <span style={{ fontSize: 11.5, color: C.faint, width: "100%" }}>{children}</span>; }
function ComponentCatalog() {
  const [seg, setSeg] = useState<"a" | "b" | "c">("a");
  const [who, setWho] = useState<string[]>(["WL"]);
  const [say, setSay] = useState("");
  return <div className="om" style={{ background: C.bg, color: C.text, border: "1px solid " + C.line, borderRadius: 18, overflow: "visible", colorScheme: "dark", fontSize: 14, lineHeight: 1.5, position: "relative" }}>
    <style>{CSS + PJ_CSS + SX + ".om .cat-row:first-child{border-top:0}@container om (max-width:760px){.om .cat-row{grid-template-columns:minmax(0,1fr)!important}}"}</style>
    <div style={{ containerType: "inline-size", containerName: "om" } as CSSProperties}>
    <CatRow name="Button" desc="primary, you, neutral, ghost, destructive · 36 e 32 px">
      <Button v="primary" icon="plus">Primary</Button><Button v="you" icon="hand">You</Button><Button icon="code">Neutral</Button><Button v="ghost">Ghost</Button><Button v="destructive" icon="trash">Destructive</Button><Button v="primary" size={32}>32 px</Button>
      <Cap>Status: default, hover, focus and disabled</Cap>
      <Button>Default</Button><Button demo="hover">Hover</Button><Button demo="focus">Foco</Button><Button disabled>Desabilitado</Button>
    </CatRow>
    <CatRow name="IconButton" desc="ghost preciso, target 36 (or 32), icon 20; open blank with icon #4338ca">
      <IconButton icon="bell" label="Default" /><IconButton icon="bell" label="Hover" demo="hover" /><IconButton icon="bell" label="Foco" kbd="G N" demo="focus" /><IconButton icon="bell" label="Aberto" open /><IconButton icon="copy" label="32 px" size={32} />
    </CatRow>
    <CatRow name="TopActions" desc="grupo da direita da barra superior">
      <TopActions open="" onOpen={() => undefined} say={setSay} mono="ui-monospace, monospace" />
    </CatRow>
    <CatRow name="SegmentedControl (SegGroup)" desc="36 px, raio 10, ativo #1c2444, contagem e faixa de cor opcionais">
      <SegGroup<"a" | "b" | "c"> label="Exemplo" value={seg} onChange={setSeg} items={[{ k: "a", label: "Todas", count: 7 }, { k: "b", label: "Needs you", count: 3, bar: "#f5a524" }, { k: "c", label: "With errors", count: 1, bar: "#f87171" }]} />
      <SegGroup<"a" | "b" | "c"> label="Icons only" value={seg} onChange={setSeg} items={[{ k: "a", icon: <I n="grid" s={15} />, aria: "Grade" }, { k: "b", icon: <I n="list" s={15} />, aria: "Lista" }, { k: "c", icon: <I n="calendar" s={15} />, aria: "Calendar" }]} />
    </CatRow>
    <CatRow name="FilterField" desc="Search or filter... single field with Filters and tokens">
      <div style={{ width: "100%", maxWidth: 460, display: "flex" }}><QuickFilter label="Exemplo de busca" title="Estado" grow options={[{ k: "todos", label: "Todos" }, { k: "abertos", label: "Abertos" }]} /></div>
    </CatRow>
    <CatRow name="PeopleCombobox (PeopleCombo)" desc="Searchable list with multiple selection">
      <div style={{ width: "100%", maxWidth: 320 }}><PeopleCombo id="cat-pc" title="Dono" people={KB_PEOPLE} selected={who} onChange={setWho} /></div>
    </CatRow>
    <CatRow name="StatusChip · TypeChip" desc="24 px, raio 7, faixa de 3 px com a cor do significado; tipo do card sempre neutro">
      <StatusChip t="you">Needs you</StatusChip><StatusChip t="bad">With errors</StatusChip><StatusChip t="agent">Rodando</StatusChip><StatusChip t="ok">Entregue</StatusChip><StatusChip t="neutral">In staging</StatusChip>
      <TypeChip type="feature" /><TypeChip type="bug" /><TypeChip type="hotfix" />
    </CatRow>
    <CatRow name="Card (Kpi, track cards cards)" desc="neutro, com faixa lateral de 3 px que leva o estado">
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(170px,1fr))", gap: 10, width: "100%" }}><Kpi label="Esperam você" value="2" sub="31 e 33" t="you" icon="hand" /><Kpi label="Achados abertos" value="0" sub="3 resolvidos" t="bad" icon="bug" /><Kpi label="Agentes" value="1" sub="card 34" t="agent" icon="bot" /><Kpi label="Custo de IA" value={usd(0.14)} sub="na sprint" t="neutral" icon="coin" /></div>
    </CatRow>
    <CatRow name="ListRow / DataTable" desc="header and lines with the same grid-template-columns">
      <div style={{ ...panel, overflow: "hidden", width: "100%" }}><div className="ox-th" style={{ gridTemplateColumns: "60px minmax(0,1fr) 120px" }}><span>#</span><span>Card</span><span>Situation</span></div>{[["33", "Pagamento por Pix", "you", "Validar"], ["34", "Corrigir arredondamento", "agent", "Rodando"]].map((r) => <div key={r[0]} className="ox-row" style={{ gridTemplateColumns: "60px minmax(0,1fr) 120px" }}><span className="om-n">{r[0]}</span><b className="om-ell" style={{ fontWeight: 600 }}>{r[1]}</b><span><StatusChip t={r[2] as Tone}>{r[3]}</StatusChip></span></div>)}</div>
    </CatRow>
    <CatRow name="SectionHeader (PageHead) · SidePanel (Panel)" desc="page title and panel with 52 px header">
      <div style={{ width: "100%", display: "grid", gap: 12 }}><PageHead eyebrow="Sprints ›" title="Sprint 1" sub="30 nov – 14 dez" /><Panel title="Agora" icon="pulse" sub="o que os agentes fazem"><span style={{ fontSize: 13, color: C.muted }}>Panel content</span></Panel></div>
    </CatRow>
    <CatRow name="Popover · Menu" desc="fundo #161c36, raio 16, itens de 36 px">
      <div className="pop" style={{ position: "relative", width: 260, padding: 8, gap: 2 }}><button type="button" className="menu-i"><I n="user" s={16} />Perfil<span className="kbd">G P</span></button><button type="button" className="menu-i"><I n="gear" s={16} />Settings<span className="kbd">⌘ ,</span></button><div className="menu-sep" /><button type="button" className="menu-i"><I n="logout" s={16} />Sign out</button></div>
    </CatRow>
    <CatRow name="Dialog" desc="title with icon, body and footer with Manter actions on the right">
      <div style={{ ...panel, background: C.panel2, borderRadius: 18, width: "100%", maxWidth: 460, overflow: "hidden" }}><div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", borderBottom: "1px solid " + C.line }}><span style={{ width: 36, height: 36, borderRadius: 11, display: "grid", placeItems: "center", background: TONE.violet.bg, border: "1px solid " + TONE.violet.bd }}><I n="flag" s={18} /></span><b style={{ flex: 1 }}>Nova sprint</b><IconButton icon="x" label="Fechar" size={32} /></div><div style={{ padding: 16, fontSize: 13, color: C.muted }}>Dialogue body.</div><div style={{ display: "flex", justifyContent: "flex-end", gap: 8, padding: "10px 16px", borderTop: "1px solid " + C.line, background: C.rail }}><Button>Cancelar</Button><Button v="primary" icon="check">Criar</Button></div></div>
    </CatRow>
    <CatRow name="Toast · Tooltip" desc="aviso curto no canto; dica com nome e atalho">
      <div className="toast" style={{ position: "relative", right: "auto", bottom: "auto" }}><I n="check" s={14} c="#86efac" />Sprint 2 removida</div>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 8px", borderRadius: 7, background: "#1c2444", border: "1px solid #2e3860", fontSize: 12 }}>Notifications<Kbd>G N</Kbd></span>
    </CatRow>
    <CatRow name="EmptyState · Skeleton" desc="empty with action; skeleton in place of content">
      <div style={{ width: "100%", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: 12 }}><EmptyState icon="inbox" title="Tudo em dia" text="No decision waiting for you." /><div style={{ display: "grid", gap: 8, alignContent: "start" }}><Skeleton h={18} w={140} /><Skeleton h={64} r={14} /><Skeleton h={64} r={14} /></div></div>
    </CatRow>
    <CatRow name="Tabs (TbTab) · ProgressBar · StepBar" desc="top bar tabs; progress bar; phase ruler">
      <div style={{ width: "100%", display: "grid", gap: 10 }}><SegGroup<"a" | "b" | "c"> tabs label="Abas" value={seg} onChange={setSeg} items={[{ k: "a", label: "Etapas" }, { k: "b", label: "Ao vivo" }, { k: "c", label: "Review" }]} /><ProgressBar pct={64} t="neutral" label="Sprint" /><ProgressBar pct={40} t="ok" label="Testes" /><StepBar phase={5} color="#f5a524" /></div>
    </CatRow>
    <CatRow name="Avatar · Count · Kbd" desc="avatar 32 px; contador neutro ou de significado; tecla">
      <span className="om-av" style={{ cursor: "default" }}>WL</span><Count n={7} /><Count n={2} t="you" /><Count n={1} t="bad" /><Kbd>⌘K</Kbd><Kbd>G N</Kbd>
    </CatRow>
    <Toast text={say} />
    </div>
  </div>;
}

const ICON_PT: Record<string, string> = { branch: "Branch", bulb: "Ideia", calendar: "Data", camera: "Foto", card: "Card", checks: "Checklist", clock: "Tempo", coin: "Custo", commit: "Commit", copy: "Copiar", edit: "Editar", ext: "Abrir fora", eye: "Ver", file: "Arquivo", globe: "Idioma", heart: "Health", help: "Ajuda", history: "History", layers: "Camadas", lock: "Bloqueado", minus: "Menos", palette: "Interface", push: "Push", route: "Fluxo", scale: "ADR", scroll: "Notas", send: "Enviar", shield: "Doctor ok", split: "Dividir", stop: "Parar", trash: "Remover", tree: "Tree", undo: "Desfazer", logout: "Sign out", sun: "Tema claro", moon: "Tema escuro", monitor: "Tema do sistema", checkall: "Marcar todas", inbox: "Caixa vazia" };
function NewIcons() {
  return <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(112px, 1fr))", gap: 10 }}>
    {Object.keys(EX).map((k) => <div key={k} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, padding: "14px 6px 10px", borderRadius: 12, border: "1px solid #2e3860", background: "#151c36", color: "#e3e7f3" }}>
      <span style={{ display: "grid", placeItems: "center", height: 36 }}><I n={k} s={32} /></span><b style={{ fontSize: 12, fontWeight: 600, color: "#f7f8fc" }}>{ICON_PT[k] || k}</b><code style={{ fontSize: 11, color: "#b4bcd6" }}>{k}</code></div>)}
  </div>;
}
function Swatches() {
  const T: [string, string, string][] = [["bg", "#070a16", "Fundo"], ["rail", "#0b1020", "Rail"], ["surface", "#151c36", "Area"], ["panel-2", "#1a2240", "Painel 2"], ["raised", "#1c2444", "Elevado / ativo"], ["border", "#2e3860", "Borda"], ["line-2", "#3a4570", "Linha 2"], ["status", "#0a0e1d", "Barra de status"], ["text", "#f7f8fc", "Texto"], ["text-2", "#e3e7f3", "Texto 2"], ["label", "#c5cbe0", "Labels"], ["meta", "#b4bcd6", "Metadados"], ["amber", "#f5a524", "Needs you"], ["green", "#86efac", "Done"], ["red", "#fca5a5", "Erro"], ["blue", "#93c5fd", "Status"], ["violet", "#8b7bff", "Main Action"]];
  return <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 8 }}>{T.map(([k, v, d]) => <div key={k} style={{ display: "flex", alignItems: "center", gap: 10, padding: 8, borderRadius: 12, border: "1px solid #2e3860", background: "#0b1020" }}><span style={{ width: 32, height: 32, borderRadius: 8, background: v, border: "1px solid #3a4570", flex: "none" }} /><span style={{ minWidth: 0 }}><b style={{ display: "block", fontSize: 12, color: "#f7f8fc" }}>{d}</b><code style={{ fontSize: 11, color: "#b4bcd6" }}>{k} {v}</code></span></div>)}</div>;
}

// Navigation, approval and loading on demand.
type Appr = "aprovada" | "aprovar" | "alterada";
const APPR: Record<Appr, { l: string; t: Tone; ic: string; d: string }> = {
  aprovada: { l: "Aprovada", t: "ok", ic: "check", d: "Approved and unchanged ever since." },
  aprovar: { l: "Para aprovar", t: "you", ic: "hand", d: "New or not yet approved: wait for you." },
  alterada: { l: "Changed since approval", t: "you", ic: "refresh", d: "It's been approved, but it's changed in Atividades this round: it needs new approval." },
};
function ApprChip({ a }: { a: Appr }) { return <StatusChip t={APPR[a].t}><I n={APPR[a].ic} s={12} />{APPR[a].l}</StatusChip>; }
interface Scr { id: string; name: string; route: string; today: string; isNew?: string; states: string[]; a: Appr; el: () => ReactNode; changed: string; h?: number }
const SCREENS: Scr[] = [
  { id: "splash", name: "Splash", route: "antes do app", today: "main.tsx (today only the warning without key, in plain text)", states: ["Iniciando", "Server not responding", "Missing session key", "Reduced motion"], a: "aprovada", el: () => <SplashDemo />, changed: "Nothing's changed since approval.", h: 640 },
  { id: "home", name: "Projects (home)", route: "/", today: "pages/Projects.tsx · UpdateBanner em update.tsx", states: ["With decisions", "Agents running", "Tudo em dia", "With errors", "Primeiro uso", "Carregando", "Update available"], a: "alterada", el: () => <Mockup />, changed: "Only the top bar has changed: now it is the same TopBar as the other screens, with the right group in the new pattern (Doctor, Notifications counting, Settings, divider and account menu). The New Design button passed to the 36 px primary Button. The rest is as approved.", h: 1100 },
  { id: "projeto", name: "Projeto e quadro (kanban)", route: "/p/:pid", today: "pages/Home.tsx, components/board.tsx, kpi.tsx, project-setup.tsx", states: ["With decisions", "Agents running", "Tudo em dia", "With errors no card", "Sem cards meus", "Preparando: ligar", "Preparando: sem Claude Code", "Preparando: analisando", "Preparando: pronto", "Doctor parado", "Carregando"], a: "alterada", el: () => <ProjectMockup />, changed: "Top bar in new pattern (the Doctor continues only with icon). Icon buttons went from 34 to 36 px and text buttons went to 36 px. The Preparing State continues here: the old screen Preparing project was fused into it.", h: 1200 },
  { id: "card", name: "Card · jornada", route: "/p/:pid/c/:card/:tela?step=", today: "pages/CardPage.tsx, screens.tsx, Refine.tsx, journey.tsx, next-step.tsx · RejectDialog, QuestionWizard, VerdictPanel", states: ["Refinement", "Planejamento", "Prompts", "Implementation", "Qualidade", "Staging", "Production", "Devolver", "Pedir ajuste", "Carregando", "Erro"], a: "aprovar", el: () => <CardMockup />, changed: "Shell, buttons, chips, segmented and KPIs exchanged for unique components; the type of card uses TypeChip.", h: 1000 },
  { id: "revisao", name: "Review", route: "/p/:pid/c/:card/review?s=&layer=&file=", today: "pages/Review.tsx, components/trace.tsx", states: ["Overview", "Guided Review", "Testes", "Rastreio", "Linha do tempo", "Custos", "Nada para revisar", "Carregando", "Erro"], a: "aprovar", el: () => <ReviewMockup />, changed: "Entered the Track section, the criterion graph \u2192 task \u2192 test that exists in the app and was Pitt. KPIs with sideband; Open finds follow red even at 0.", h: 940 },
  { id: "aovivo", name: "Agente ao vivo", route: "/p/:pid/c/:card/live", today: "pages/Live.tsx", states: ["Agente rodando", "Terminou", "Parou com erro", "No execution", "Carregando"], a: "aprovar", el: () => <LiveMockup />, changed: "single components; Stop is neutral contour with red icon.", h: 900 },
  { id: "doctor", name: "Doctor", route: "qualquer /p/:pid com health.ok falso", today: "components/health.tsx · HealthPage, HealthDialog", states: ["Compulsory pendence", "Falta o contexto", "First verification", "Dialogue: up to date with warnings", "Verificando"], a: "aprovar", el: () => <DoctorMockup />, changed: "In the bar, the Doctor is only the icon with the status point and opens a popover; this is the screen that takes the project when something blocks. Texts without \u201ckit\u201d.", h: 900 },
  { id: "novocard", name: "Novo card", route: "/p/:pid/new?sprint=", today: "pages/Home.tsx · NewCardDialog", states: ["Escrever o card", "Bug com severidade", "Buscar no tracker", "Projeto sem contexto", "Erro ao criar"], a: "aprovar", el: () => <NewCardMockup />, changed: "Tracker search has become the unique Search or filter... field with Filters and tokens. Types only feature, bug and hotfix.", h: 900 },
  { id: "sprints", name: "Sprints", route: "/p/:pid/sprints[/:id]", today: "pages/Sprints.tsx, components/sprints.tsx · SprintDialog, CloseSprintDialog, RemoveSprintDialog", states: ["Lista", "Detalhe da sprint", "Nova sprint", "Encerrar sprint", "Remover sprint", "Nenhuma sprint hoje", "Primeira sprint", "Carregando"], a: "aprovar", el: () => <SprintsMockup />, changed: "Sprints are global: the text says they are valid for all projects, the list shows which projects have cards in each sprint and the detail won the Project column. Dialogue entered Remove sprint, which exists in the app.", h: 980 },
  { id: "notificacoes", name: "Notifications", route: "sino da barra superior e tela completa", today: "components/notifications. tsx (only popover)", isNew: "Tela completa nova; o popover existe", states: ["Todas", "Unread", "Needs you", "Agrupadas por projeto", "Popover do sino", "Vazio", "Carregando"], a: "aprovar", el: () => <NotificationsMockup />, changed: "New screen. Group by date or by project, filter into All Marinha, Unreadnicamente and Needs you, mark one or all as read and has been empty. The bell opens a compact popover with View all.", h: 900 },
  { id: "paleta", name: "Paleta ⌘K", route: "sobreposta (⌘K)", today: "components/shell.tsx · Palette", states: ["Tudo", "Buscando", "Blocked action", "Nada encontrado"], a: "aprovar", el: () => <PaletteMockup />, changed: "Unique components and new top bar underneath.", h: 820 },
  { id: "configuracoes", name: "Settings", route: "superimposed (configuration icon; avatar \u203a Profile)", today: "shell.tsx · SettingsDialog, profile.tsx, models.tsx, prefs.ts", states: ["Perfil", "Interface", "Modelos", "Fluxo dos agentes", "Carregando", "Erro ao salvar"], a: "aprovar", el: () => <SettingsMockup />, changed: "The four sections of the actual app: Profile, Interface, Models and Agent Flow. The About section is out (product decision); the version is in the bottom of the navigation.", h: 820 },
  { id: "popovers", name: "Popovers e modais", route: "sobrepostos", today: "new-menu.tsx, shell.tsx · ProjectMenu, board.tsx · CardDetails, update.tsx · UpdateDialog", states: ["Menu Novo", "Menu do projeto", "Detalhes do card", "Update", "Unconnected update"], a: "aprovar", el: () => <PopoversMockup />, changed: "The notifications came out of here on their own screen. The Project Menu (exchange project from the top bar) that exists in the app was missing.", h: 820 },
  { id: "arquivos", name: "Arquivos e git", route: "/p/:pid/files?path= ou ?panel=git", today: "pages/Files.tsx, components/git.tsx, diff.tsx, commit.tsx", states: ["Arquivo", "Markdown", "Git with changes", "Git limpo", "Binary", "Carregando", "Erro"], a: "aprovar", el: () => <FilesMockup />, changed: "Tree filter in single field Search or filter...; Commit amber when there are changes.", h: 900 },
  { id: "sessoes", name: "Involvements", route: "/p/:pid/sessions[/:id]", today: "pages/Sessions.tsx, components/chat.tsx", states: ["Conversa", "Agente trabalhando", "New session", "Carregando"], a: "aprovar", el: () => <SessionsMockup />, changed: "Unique components. Introdu\u00e7\u00e3o.", h: 900 },
  { id: "conhecimento", name: "Conhecimento", route: "/p/:pid/knowledge?tab=", today: "pages/Knowledge.tsx · NewEntryDialog, SimpleEntryDialog, GenerateDialog", states: ["With suggestions", "Agente gerando", "Regras", "Vazio", "Novo ADR", "Nova regra", "Gerar com o agente", "Carregando"], a: "aprovar", el: () => <KnowledgeMockup />, changed: "New rule entered and Generate with agent, dialogues that exist in the app and were missingrgi.", h: 900 },
  { id: "terminal", name: "Terminal", route: "/terminal?view=journal&term=", today: "pages/Terminal.tsx", states: ["Terminais", "Dividido", "Journal", "Abrir terminal", "Fechar rodando", "Vazio", "Carregando", "Windows"], a: "aprovar", el: () => <TerminalMockup />, changed: "Project and command filters in the single field. The Terminal icon is the original.", h: 900 },
  { id: "naoencontrado", name: "Project not found", route: "/p/:pid confian\u00e7a invalid", today: "App.tsx · Empty", states: ["Pasta movida", "Link quebrado", "Procurando"], a: "aprovar", el: () => <NotFoundMockup />, changed: "Unique components.", h: 760 },
  { id: "conexao", name: "Global connection and errors", route: "qualquer rota", today: "Shell. tsx \u00b7 StatusBar alcatr\u00e3o; server.py (page without build and 403 key); App.tsx", isNew: "New warnings; in the app today only text", states: ["No Connection", "Reconectando", "Invalid key", "App sem build", "Loading projects"], a: "aprovar", el: () => <ConnectionMockup />, changed: "New screen, from crossover to app: each connection or session failure wins a clear warning, with the right action.", h: 760 },
];
const FUND: { id: string; name: string; a: Appr }[] = [
  { id: "cores", name: "Cores e tipografia", a: "aprovada" },
  { id: "icones", name: "Icons", a: "alterada" },
  { id: "barra", name: "Barra superior", a: "aprovar" },
  { id: "componentes", name: "Componentes", a: "aprovar" },
];
const goTo = (id: string) => { const el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); };
function Anchor({ id }: { id: string }) { return <div id={id} style={{ scrollMarginTop: 16, height: 0 }} />; }

function IndexList({ onGo, compact }: { onGo?: () => void; compact?: boolean }) {
  const [q, setQ] = useState("");
  const [st, setSt] = useState<"todas" | Appr>("todas");
  const items = [...FUND.map((f) => ({ id: "f-" + f.id, g: "Fundamentos", name: f.name, a: f.a, n: "" })), { id: "inventario", g: "Inventory", name: "An inventory of the agsts.", a: "aprovar" as Appr, n: "" }, ...SCREENS.map((s, i) => ({ id: "tela-" + s.id, g: "Telas", name: s.name, a: s.a, n: String(i + 1) }))];
  const cnt = (a: Appr) => items.filter((x) => x.a === a).length;
  const shown = items.filter((x) => (st === "todas" || x.a === st) && (!q || (x.name + " " + x.g).toLowerCase().includes(q.toLowerCase())));
  const STL: Record<string, string> = { todas: "Todas", aprovada: "Aprovada", aprovar: "Para aprovar", alterada: "Alterada" };
  return <div style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
      <div style={{ display: "flex", flex: "1 1 240px", minWidth: 0 }}><FilterField value={q} onValue={setQ} placeholder="Search or filter…" label="Buscar tela" onClear={() => { setQ(""); setSt("todas"); }}
        sections={[{ id: "st", title: "Approval", value: st, onChange: (k) => setSt(k as "todas" | Appr), options: [{ k: "todas", label: "Todas" }, { k: "aprovada", label: "Aprovada" }, { k: "aprovar", label: "Para aprovar" }, { k: "alterada", label: "Changed since approval" }] }]}
        tokens={st === "todas" ? [] : [{ id: "st", label: "Approval:" + STL[st], onRemove: () => setSt("todas") }]} /></div>
      {!compact && <SegGroup<"todas" | Appr> label="Approval" value={st} onChange={setSt} scroll items={[{ k: "todas", label: "Todas", count: items.length }, { k: "aprovada", label: "Aprovadas", count: cnt("aprovada"), bar: "#4ade80" }, { k: "aprovar", label: "Para aprovar", count: cnt("aprovar"), bar: "#f5a524" }, { k: "alterada", label: "Alteradas", count: cnt("alterada"), bar: "#f5a524" }]} />}
    </div>
    <div style={{ display: "grid", gridTemplateColumns: compact ? "minmax(0,1fr)" : "repeat(auto-fill,minmax(260px,1fr))", gap: 6 }}>
      {shown.length === 0 ? <span style={{ fontSize: 13, color: C.faint, padding: 8 }}>Nenhuma tela com esse nome.</span> : shown.map((x) => <button key={x.id} type="button" className="menu-i" onClick={() => { goTo(x.id); if (onGo) onGo(); }} style={{ height: 40, border: "1px solid " + C.line, background: C.panel }}>
        <span style={{ width: 22, textAlign: "right", fontSize: 11.5, color: C.faint, fontVariantNumeric: "tabular-nums", flex: "none" }}>{x.n || <I n={x.g === "Inventory" ? "list" : "layers"} s={13} />}</span>
        <span className="om-ell" style={{ flex: 1, minWidth: 0 }}>{x.name}</span>
        <span title={APPR[x.a].l} aria-label={APPR[x.a].l} style={{ display: "inline-flex", color: TONE[APPR[x.a].t].ink, flex: "none" }}><I n={APPR[x.a].ic} s={14} /></span>
      </button>)}
    </div>
  </div>;
}
function FloatingIndex() {
  const [open, setOpen] = useState(false);
  return <div className="om" style={{ position: "fixed", right: 20, bottom: 20, zIndex: 90, background: "transparent" }}>
    {open && <div className="pop" role="dialog" aria-label="Proposal index" style={{ position: "absolute", right: 0, bottom: 48, width: 340, maxWidth: "calc(100vw - 40px)", maxHeight: "70vh", overflowY: "auto" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}><b style={{ flex: 1 }}>Contents</b><IconButton icon="x" label="Fechar" size={32} onClick={() => setOpen(false)} /></div>
      <IndexList compact onGo={() => setOpen(false)} />
    </div>}
    <Button v="primary" icon="list" onClick={() => setOpen(!open)}>Contents</Button>
  </div>;
}
function Lazy({ children, h }: { children: ReactNode; h: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  const [minH, setMinH] = useState(h);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === "undefined") { setOn(true); return undefined; }
    const io = new IntersectionObserver((es) => { for (const e of es) { if (e.isIntersecting) setOn(true); else { if (el.offsetHeight > 120) setMinH(el.offsetHeight); setOn(false); } } }, { rootMargin: "500px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} style={{ minHeight: on ? undefined : minH }}>{on ? children : <div className="om" style={{ height: minH, borderRadius: 18, border: "1px dashed #3a4570", background: "#0b1020", display: "grid", placeItems: "center" }}><Button onClick={() => setOn(true)}>Mostrar a tela</Button></div>}</div>;
}
function ScreenMeta({ s, i }: { s: Scr; i: number }) {
  return <div className="om" style={{ background: "#0b1020", color: C.text, border: "1px solid " + C.line, borderRadius: 14, padding: "12px 16px", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: "10px 18px", alignItems: "start", marginBottom: 12, boxShadow: stripOf(TONE[APPR[s.a].t].dot) }}>
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}><span style={{ ...lab }}>Screen {i + 1} · approval</span><span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}><ApprChip a={s.a} />{s.isNew && <StatusChip t="violet">New in proposal</StatusChip>}</span></div>
    <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}><span style={{ ...lab }}>Rota</span><code style={{ fontSize: 12.5, color: C.text2, overflowWrap: "anywhere" }}>{s.route}</code></div>
    <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}><span style={{ ...lab }}>No app hoje</span><span style={{ fontSize: 12.5, color: C.text2, overflowWrap: "anywhere" }}>{s.isNew ? s.isNew + " · " : ""}{s.today}</span></div>
    <div style={{ gridColumn: "1 / -1", fontSize: 13, color: C.text2 }}><b style={{ color: C.text }}>O que mudou: </b>{s.changed}</div>
  </div>;
}
function Inventory() {
  const cols = "36px minmax(140px,1fr) minmax(140px,0.9fr) minmax(0,1.5fr) 214px";
  return <div className="om" style={{ background: C.bg, color: C.text, border: "1px solid " + C.line, borderRadius: 16, overflow: "hidden", fontSize: 13 }}>
    <style>{".om .inv-th,.om .inv-r{display:grid;grid-template-columns:" + cols + ";column-gap:12px;align-items:center;padding:0 14px}.om .inv-th{height:40px;background:#0b1020;font-size:12px;font-weight:600;color:#c5cbe0}.om .inv-r{min-height:64px;border-top:1px solid #2e3860;cursor:pointer;padding-top:8px;padding-bottom:8px}.om .inv-r:hover{background:#ffffff08}@container inv (max-width:940px){.om .inv-th{display:none}.om .inv-r{grid-template-columns:32px minmax(0,1fr)!important}.om .inv-r>:nth-child(n+3){grid-column:2}}"}</style>
    <div style={{ containerType: "inline-size", containerName: "inv" } as CSSProperties}>
      <div className="inv-th"><span>#</span><span>Tela e estados</span><span>Rota</span><span>No app hoje</span><span>Approval</span></div>
      {SCREENS.map((s, i) => <div key={s.id} className="inv-r" role="link" tabIndex={0} onClick={() => goTo("tela-" + s.id)} onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => { if (e.key === "Enter") goTo("tela-" + s.id); }}>
        <span className="om-n" style={{ color: C.faint }}>{i + 1}</span>
        <span style={{ minWidth: 0 }}><b style={{ display: "flex", alignItems: "center", gap: 6, color: "#c4b5fd" }}>{s.name}<I n="arrow" s={13} /></b><span style={{ display: "block", fontSize: 12, color: C.faint }}>{s.states.length} estados: {s.states.join(", ")}</span></span>
        <code style={{ fontSize: 12, color: C.text2, overflowWrap: "anywhere" }}>{s.route}</code>
        <span style={{ fontSize: 12.5, color: C.text2, overflowWrap: "anywhere" }}>{s.isNew && <span style={{ display: "inline-flex", marginRight: 6, verticalAlign: "middle" }}><StatusChip t="violet">Nova</StatusChip></span>}{s.today}</span>
        <span><ApprChip a={s.a} /></span>
      </div>)}
    </div>
  </div>;
}
function Legend() {
  return <div className="om" style={{ display: "flex", flexWrap: "wrap", gap: 10, background: "transparent" }}>{(["aprovada", "aprovar", "alterada"] as Appr[]).map((a) => <div key={a} style={{ flex: "1 1 220px", display: "flex", flexDirection: "column", gap: 6, padding: "12px 14px", borderRadius: 12, border: "1px solid #2e3860", background: "#0b1020" }}><span><ApprChip a={a} /></span><span style={{ fontSize: 12.5, color: "#c5cbe0" }}>{APPR[a].d}</span></div>)}<div style={{ flex: "1 1 220px", display: "flex", flexDirection: "column", gap: 6, padding: "12px 14px", borderRadius: 12, border: "1px solid #2e3860", background: "#0b1020" }}><span><StatusChip t="violet">Nova na proposta</StatusChip></span><span style={{ fontSize: 12.5, color: "#c5cbe0" }}>Screen or state that doesn't exist on the app today.</span></div></div>;
}
function Dark({ children }: { children: ReactNode }) { return <div className="om" style={{ background: "#070a16", color: "#f7f8fc", border: "1px solid #2e3860", borderRadius: 16, padding: 16 }}>{children}</div>; }

const EXTRA: Record<string, () => ReactNode> = {
  splash: () => <>{<>
        <Text>First screen of the stream. The icon lights up (trails drawn, then amber, blue and green), ORCH enters firmly, the studio appears as brushstroke on the original lettering (mask with gradient sweeping from left to right) and only then appears the bar with the actual steps. The mark ends at about 1.2 s and the bar at about 1.6 s. With reduced movement, everything appears ready and only the text of the steps changes.</Text>
        <Table columns={["Etapa", "What runs in the code", "Se falhar"]} rows={STEPS.map((s) => [s.t, s.d, s.k === "token" ? "Tela Missing session key: pede para abrir o link do terminal" : s.k === "server" ? "Card de erro com Tentar de novo e Ver detalhes" : s.k === "doctor" ? "Segue para o app; a tela do projeto mostra o doctor parado" : "Segue para o app e mostra o erro no toast, como hoje"])} />
        <Table columns={["Tempo", "O que acontece"]} rows={[["0 a 0,45 s", "Icon enters (scale 0.88 \u2192 1) and the tracks are drawn"], ["0,16 a 0,64 s", "Âmbar, azul e verde acendem em sequência"], ["0,46 a 0,76 s", "ORCH entra firme (fade e 5 px)"], ["0,72 a 1,22 s", "studio pintado como pincelada"], ["1,1 a 1,6 s", "Thin bar and status line with steps; footer version"]]} />
      </>}</>,
  home: () => <details className="spec"><summary>Approved home specification: anatomy, states, lateral range and interactions</summary>{<>
        <Table columns={["Zona", "Content", "Dados hoje"]} rows={[
          ["Header", "Greeting with profile name and a live summary phrase (\u201c2 decisions await you in 1 project\u201d). \u201cNew project\u201d continues in the top bar.", "Available: `profile.name' and sum of `summaries'"],
          ["Fila “Esperando você”", "List of decisions of all projects: card, title, project, phase, what is asked, age. Line expands with summary and \u201cOpen Review\u201d. \u201cReview in sequence\u201d button.", "Part Ocidentais: `CardSummary` and `pendingDecision()` exist, but the board only loads from the open project.lco."],
          ["Faixa de KPIs", "Four global clickable numbers: You're expected, Agents working, Cards in progress, AI cost 7 days with delta and sparkline.", "Available: sum of `waiting`, `agents`, `open`, `cost`, `costBefore`, `costByDay` (the StatusBar already sums up)"],
          ["Barra de filtros", "Single field \u201cSearch or filter...\u201d with the button \u201cFilters\u201d (Time and Priority in popover, active filters like removable tokens Marinha), grid/list alternator and \u201cLegenda\u201d grouped, all with 36 px and radius of 10 px; below, the situation segmented group with the 3 px bar in the color of the track and count (All, Needs you, With errors, Agents, On-Day, Stop).", "Available: `inState`, `involves`; view preference already uses localStorage"],
          ["Project card", "Badge, name inject\u00e1vel, stack, menu, status chip, sprint bar, three labeled metrics and a contextual verb button. Clickable whole card, 340 px high and the same width throughout the grid. The side track brings the project classification on all cards; the background is neutral.", "Available: `ProjectSummary` (sprint, stack, developers, series per day)"],
          ["It's not a trip. \u201cTo go to the first part\u201d", "Traced edge, path, checklist of the four steps of preparation with progress, button \u201cPrepare project\u201d.", "Available:`prepareProject`; progress by step requires the status of the init"],
          ["Painel lateral", "\u201cNow\u201d (the latest action of each agent), \u201cRecent activityQual\u201d and shortcuts. Down to the endg\u00e1age on narrow screens.", "Parcial: `card.live` e `updatedAt` existem por card; falta agregar entre projetos"],
          ["Barra de status", "Keep the overall summary, without repeating the pill on each card.", "It already exists"],
        ]} />
      </>}{<>
        <Table columns={["Estado", "Gatilho", "Tratamento"]} rows={[
          ["Primeiro uso", "`projects.length === 0`", "Welcome, the four-step cycle, \u201cOpen repository folder\u201d and an example project."],
          ["Carregando", "Lista ou resumos ainda sem resposta", "Skeletons instead of KPIs and cards instead of today\u2019s \u201c\u2013\u201d. I did not see a loaded list flag: you need 'projectsLoaded'."],
          ["Needs you", "`summary.waiting > 0`", "I point amber on the left, amber button \u201cReview n decisions\u201d, project at the top of the sort by priority, item in the queue."],
          ["With errors", "An agent stopped with error (bad card)", "Red track, red chip with motive, neutral button \u201cSee error\u201d that opens the card; comes right after Needs you in priority."],
          ["Agente rodando", "`summary.agents > 0`", "Blue dot pulsing, \u201cFollow Live\u201d button, line on the \u201cNow\u201d panel, count on the status bar."],
          ["Pendências do doctor", "`health.pending.length > 0`", "Red chip on the card that opens 'HealthDialog' (already exists); the primary button turns 'Resolve to-do'."],
          ["Para iniciar", "`!git || !initialized`", "Checklist with real steps; without git, the first step is \u201cRodar git init\u201d; during preparation, \u201cPreparing... 2 of 4\u201d."],
          ["Sem sprint", "`!summary.sprint`", "Neutral chip, dashed warning in place of the bar and button \u201cCreate sprint\u201d."],
          ["Folder not found", "`!project.exists`", "Fainted card with \u201cLocate folder\u201d and \u201cRemove from list\u201d."],
          ["Em dia", "Nenhum dos anteriores", "Discreet green chip; no highlight, not to compete."],
          ["No connection to the orchid serves", "Falha na API", "Banner at the top of the page with \u201cTry Again\u201d; cached data remains visible."],
        ]} />
      </>}{<>
        <Text>Every home card has a 3 px stripe on the left edgeminha accompanying the radius of the card. She says what situation the item is in; the rest of the card is neutral. The same rule applies to KPI cards, list lines and queue lines “Waiting for you.” The card type (feature, bug, hotfix) appears on a chip with icon next to the title and never changes the track color.</Text>
        <Table columns={["Faixa", "Cor", "Quando", "Onde o dado vive"]} rows={[
          ["Espera você", "Âmbar #f5a524", "The project has pending decision (`waiting > 0`)", "`ProjectSummary.waiting`"],
          ["With errors", "Vermelho #f87171", "An agent stopped making a mistake and no one took it back. Win the pending decision in the ranking", "Partial: the card already has the error situation (`Tone` bad); the project summary needs to bring the count"],
          ["Agente rodando", "Azul #60a5fa", "There are agents working and nothing awaits you ('agents > 0`)", "`ProjectSummary.agents`"],
          ["Em dia", "Verde #4ade80", "Projeto pronto, com sprint e sem pendência", "Derivado dos anteriores"],
          ["Parado ou sem atividade", "Neutro #8a93b8", "Para iniciar (sem git ou sem init) ou sem sprint hoje", "`git`, `initialized`, `sprint`"],
        ]} />
        <Text>Priority when more than one rule applies: waiting for you, with errors, agent running, to start, no sprint, up to date. The track color appears on the filter chips themselves; the full legend opens from the “Legend” button in a popover with a mini-card per state, and hovering a card shows “Track: state”. On KPIs the track follows the number: waiting for you is amber, agents working is blue, and totals (cards in progress, AI cost) stay neutral.</Text>
      </>}{<>
        <Table columns={["Interaction", "Comportamento", "Situation"]} rows={[
          ["⌘K / Ctrl+K", "Existing palette with decisions (\u201cOD-12 \u00b7 waits for you\u201d), projects, \u201cNew project\u201d and quick filters", "Existe; estender `Palette`"],
          ["/", "Foca o filtro por nome dos projetos", "Novo"],
          ["G", "Alterna grade e lista", "Novo"],
          ["N", "Abre “Abrir projeto”", "New (C and S already exist within the project)"],
          ["Click the card or Enter", "Open the project in the right place: decision queue, live, sprints or start", "New (today only the)"],
          ["Menu ⋯", "Abrir no editor, mostrar a pasta, atualizar os arquivos, remover da lista", "Existe; mantido"],
        ]} />
        <Properties items={[
          { label: "Cor", value: "Maintains current identity (fund #070a16, panels #0d1224, violet as main action). Amber #f5a524 just for \u201cneed you\u201d, blue #60a5fa for agents, green #4ade80 for up to date." },
          { label: "Tipografia", value: "Inter. Salute 28/32 semibold, numbers 24\u201328 with 'tabular-nums', labels 12 px in medium gray, never below." },
          { label: "Space and shape", value: "8 px grid, cards with radius 16 and padding 20, 1 px edges; purple glow only on the bottom and the primary button." },
          { label: "Movimento", value: "150 ms ease-out em hover e foco; pulso lento nos agentes; barra de sprint animada. Tudo desligado com `prefers-reduced-motion`." },
          { label: "Layout", value: "Coluna principal com grade `auto-fill minmax(300px, 1fr)` e painel lateral de 240–320 px; abaixo de ~1100 px o painel desce para o fim." },
        ]} />
      </>}</details>,
  projeto: () => <>{<>
        <Text>Even home shell, with the top bar shared by all screens (64 px, a single line, unbreakable; in narrow width add the search text and tabs, and the icon remains): the mark, project selector, tabocracia, search, Doctor button only with icon and status point, bell, balas, settings and avatar. The rail shows the project sections, with the violet bar in the active item. Bell, open settings and update are white background and dark violet icon. The avatar Segue has white edge, transparent background and initials in lilac.</Text>
      </>}<details className="spec"><summary>Approved specification of table and states</summary>{<>
        <Text>The frame gained fixed header by column, own vertical scrolling, search, filters, grouping and the “Legenda” color button. All cards have the same width (256 px per column) and same height (160 px); the Fechar title in two lines, the truncated rest with reticence and the footer is stuck below, in fixed columns: tests, criteria, time and cost. Test the above options: By type, List, Simular drag and the scenario “Agents running”, where the column bursts the WIP limit.</Text>
        <Table columns={["RESERVAR Classification (sideband)", "Cor", "Regra", "Dado"]} rows={[
          ["Needs you", "Âmbar", "Card with pending decision (pendingDecision) or column Needs you. Wins the amber seal \u201cNeeds you\u201d.", "pendingDecision(card)"],
          ["With errors", "Vermelho", "Bad card. Wins the red seal \u201cWith errors\u201d; comes before the pending decision.", "tileView(card).tone === bad"],
          ["Agente rodando", "Azul", "status===agent; agent icon in place of avatar and pulsating point.", "card.situation"],
          ["Entregue", "Verde", "situation === done.", "card.situation"],
          ["Stopped or waiting", "Neutro", "Ready to proceed, draft or unrepentant validation.", "tone ready ou homolog"],
        ]} />
        <Table columns={["Parte do quadro", "Comportamento", "Observation"]} rows={[
          ["Tipo do card", "Small chip with Lucide icon: feature (sparkles), bug (bug) and hotfix (zap). The chip is neutral and never changes the color of the track.", "The real guys are just these three: CardType in domain/card.ts. There's no crying or spike."],
          ["Column Header", "Fixed at the top of of the column: color point of the state, name, pill counter and, when bursting, the amber seal \u201cWIP 3/2\u201d.", "The WENFR limit is both optional and new; today the app does not have. Pattern hintENFR2 in Agents running."],
          ["Coluna", "Subtle background, 12 px of space between columns,c\u00e9ptical scrolling (max. 580 px) and smooth horizontal scrolling with fitting.", "Empty columns show icon, title and hint of what appears there."],
          ["Card", "Type, monospaced ID, agent icon when running and avatar from the owner, title, 10-phase bar, status (with the seal when needing you), and online meta: tests, criteria, time and cost.", "Hover eleva o card 2 px; a faixa acompanha o raio de 12 px."],
          ["Arrastar", "Simulated: the source card gets fainted, the destination column gains violet dashed edge and a space \u201cLet go here\u201d, and the card rises slightly tilted.", "The app does not move card by drag today; each phase step is a decision action."],
          ["Barra de cima", "First the group \u201cMy cards\u201d/\u201cAll\u201d, then the single field \u201cSearch or filter...\u201d with the button \u201cFilters\u201d (Type and Owner in popover; Owner is a list with search and multiple choice, with \u201cI\u201d first, and active filters turned removable tokens like \u201c Owner: Alex +2\u201d) and the group of actions with \u201cSimular drag\u201d and \u201cLegenda\u201d; below, the segmented situation group with the 3 px bar in the color of the track (All, Needs you, With errors, Agents, Delivered, Freezes). Group by status or by type and the frame/list toggle is on the top line. All controls have 36 px and 10 px radius.", "A lista usa os mesmos filtros, a mesma faixa e o mesmo chip."],
        ]} />
        <Text>Card owner: It is who created the card, identified by git primeiro e-mail, and so it is the same on any machine. In the real orchid, cards 31 to 34 were created by Ana Dev; here Cancelar owners were varied on purpose, with two fictional colleagues (AR, Alex Ribeiro, and CM, Camila Moraes), marked as an example in the name that appears when passing the mouse over the avatar. The “My Cards / All” selector starts with “My Cards”, and the choice is saved on the machine, not on the project. Selector counts follow the search and type filters. In “My cards”, if colleagues have cards with error or need you in the sprint, a discreet line warns and offers “See All”.</Text>
      </>}{<>
        <Table columns={["Estado", "Code trigger", "Tratamento"]} rows={[
          ["With decisions", "pendingDecision(c) em algum card", "Fila no topo com a mais antiga aberta; badge âmbar no rail e no sino"],
          ["Agents running", "situation === agent", "Coluna azul, painel Agora e Ao vivo na lista"],
          ["Tudo em dia", "no decision or agent", "Sem fila; KPIs seguem com as mesmas cores, inclusive o 0 âmbar"],
          ["Preparando o projeto", "useWorkBlock(pid) e ProjectSetup", "4-step Stepper ( Lamentan (connect, analyze, check, ready) at the top of the Home, in the interconnected style of the home. Variations: no call, no Claude Code, analyzing, and that's it. New card is disabled until the end."],
          ["With errors no card", "tone bad em algum card", "Track and red stamp on card, red line in row Needs you with the button \u201cSee error\u201d"],
          ["Doctor parado", "health.ok falso", "Panel in place of the frame, with the mandatory item in red and the warning in amber"],
          ["Carregando", "boardLoading", "Esqueleto dos KPIs, das colunas e do Agora"],
        ]} />
      </>}</details></>,
  card: () => <>{<>
        <Text>Route /p/:pid/c/:card/:screen. Today: CardPage. Tsx, screens. tsx and Refine.tsx (1,175 lines). The journey replaces the 10-phase stepper with 7 steps that the developer recognizes. The action bar at the end always tells what is missing and who acts.</Text>
        <Table columns={["Decision", "Por quê"]} rows={[
          ["Jornada em 7 colunas fixas, com 60 px de altura", "Each step shows the state by the color of the track: green completed, amber awaits you, blue agent working. Nothing changes between the cards."],
          ["An action bar on the footer of each step", "Adds what is now spread (AodgeActionBar, NextStep, warnings): the message on the left and the buttons on the right. Approving is amber because it depends on you; Returning is outline."],
          ["Questions of refinement ultimo once at a time, with shortcuts", "The doubt wizard has 52 px options numbered (1\u20139), with the agent's suggestion marked. Size and document are in a fixed column of 320 px."],
          ["Coverage of criteria as table", "The test, task, test and situation in fixed columns; the gap appears in escrito amber and is counted on the panel seal."],
          ["Ask adjustment opens a side panel, not another screen", "A conversa com o agente fica ao lado do commit, e o agente nunca commita."],
        ]} />
      </>}</>,
  revisao: () => <>{<>
        <Text>Route / som/:pid/c/:card/review. Today: Review. tsx (676 lines, 7 tabs). The proposal leaves 5 sections on a fixed side list of 210 px; Findings and Committees enter the overview and guided review, without own tabs.</Text>
        <Table columns={["Decision", "Por quê"]} rows={[
          ["Six numbers fixed in the overview", "Files, criteria, tests, open findings, lead time and cost, each with its fixed color. Open finds are always red, even zeroed, like amber waiting for you."],
          ["\u201cNeed your attention\u201d with direct link", "Each to-do leads to the right layer of the guided review."],
          ["Layer Guided Review", "One task at a time: what it proves, how it was done and diff. Mark as revised only keeps where you left off."],
          ["Custos por fase e por modelo", "A barra separa a primeira passada (violeta) do retrabalho (âmbar)."],
        ]} />
      </>}</>,
  aovivo: () => <>{<>
        <Text>you're gonna be okay. Today: Live. you Left transcript and a fixed column of 300 px with tasks, files and activities.</Text>
        <Table columns={["Decision", "Por quê"]} rows={[
          ["Status range at the top, with one color per situation", "Azul pulsando: rodando. Âmbar: terminou e o commit espera você. Vermelho: parou com erro, com Tentar de novo."],
          ["Transcription in 3 fixed columns", "Time, icon and what happened; command output appears in a terminal block."],
          ["No permission is no mistake", "Um comando bloqueado aparece neutro, com o cadeado, porque o agente segue por outro caminho."],
        ]} />
      </>}</>,
  doctor: () => <>{<>
        <Text>Today: HealthPage and HealthDialog in components/health.tsx. The page takes the place of any project route as long as there is mandatory pending; the dialogue opens by the doctor's seal in the top bar.</Text>
        <Table columns={["Decision", "Por quê"]} rows={[
          ["A header that tells the size of the problem", "Red when the orchid is stopped, amber when only the context is missing, violet at first check and green on time."],
          ["Checks in a table of 5 fixed columns", "State, name, single-space detail, situation and action. The action is always in the same column, aligned to the right."],
          ["Solving is violet and corrects aloneduz", "Solving automatics brings together everything the doctor can fix; the --fix orchid doctor command is below for those who prefer the terminal."],
        ]} />
      </>}</>,
  novocard: () => <>{<>
        <Text>Route /p/:pid/new. Today: NewCardDialog on pages/Home.tsx. A dialogue only to write or search the tracker, with the fields inlandeses and three fixed columns.</Text>
        <Table columns={["Decision", "Por quê"]} rows={[
          ["Origem e tipo lado a lado, como seletores", "These are the two choices that change the rest of the form: severity only appears in bug and hotfix."],
          ["The foot noutras says what happens when creating", "Follow the preference Start refinement when creating; the button turns Create card when it is turned off."],
          ["Lock explained within dialogue", "Sem contexto, o motivo e o atalho Analisar aparecem em âmbar no topo, e Criar fica desligado."],
        ]} />
      </>}</>,
  sprints: () => <Table columns={["Decision", "Por quê"]} rows={[
    ["Sprints globais, no banco global do orch", "They are valid for all projects; creating, closing and removing affect everyone. The screen says that in the subtitle and dialogues."],
    ["Coluna Projects com cards na lista", "Each sprint shows which projects there are cards and how many; in Lhe detail, each card says what project it is."],
    ["Today's sprint at the top, with burndown and 4 numbers", "You're always amber and agents always working blue, like home."],
    ["Remove only without cards", "The button disappears from the path when there are cards (it stays off with the reason); with cards, the way is to close and move the open ones."],
    ["Dias fora como uma grade de datas", "Clicking scratches the day and the end is recalculated on time."],
  ]} />,
  notificacoes: () => <><Text>What the app notifies today and how each notice appears. Color follows meaning: amber needs you, red is error, green is done.</Text><Table columns={["Tipo", "Quando", "Cor", "No app hoje"]} rows={[
    ["Revisar e aprovar", "Spec, plan or step ready for approval", "Âmbar", "Approved decision"],
    ["Aprovar prompts", "Prompts das tasks prontos", "Âmbar", "Approved decision"],
    ["Answer questions", "The refinement has no doubts", "Âmbar", "Approved decision"],
    ["Revisar e commitar", "Changes waiting commit", "Âmbar", "decision commit"],
    ["Dar o veredito", "Code review terminou", "Âmbar", "verdict decision"],
    ["Testes falhando", "The suite failed and the card awaits you", "Vermelho", "Failing-tests decision"],
    ["Up for approval \u00b7 production", "Card pronto para o deploy", "Âmbar", "deploy-homolog, deploy-production"],
    ["Validate criteria", "Validate criteria under approval", "Âmbar", "valid decision"],
    ["Card parado: limite do Claude", "Atingiu o limite de uso; mostra quando volta", "Vermelho", "bloqueio limit (resetsAt)"],
    ["Card parado: falhas seguidas", "Multiple sequence failures", "Vermelho", "bloqueio failures"],
    ["Card parado: outro motivo", "Parou por outro motivo", "Vermelho", "bloqueio other"],
    ["Decisions by project", "desonra On the Project list: n decisions waiting for you", "Âmbar", "popover em Projects"],
    ["Shipped (proposal)", "Card has reached production senha", "Verde", "Don't warn today"],
  ]} /></>,
  paleta: () => <>{<>
        <Text>Today: Palette in components/shell. Tsx, a flat list. The proposal groups by type and puts decisions that await you at the top,boli in amber.</Text>
        <Table columns={["Decision", "Por quê"]} rows={[
          ["Fixed groups: You' ejacula\u00e7\u00e3o, Actions, Go to, Cards, Projects, Studio", "A mesma ordem sempre; a busca junta cards, arquivos e ADRs."],
          ["Lines of 40 px in 3 columns: icon, text and hint", "Shortcuts (C, S, G A) are in the tip column in monospaced."],
          ["Blocked action shows lock and motive", "Instead of disappearing, New viagem card becomes visible and tells why it does not open."],
        ]} />
      </>}</>,
  configuracoes: () => <Table columns={["Section", "O que configura", "No app hoje"]} rows={[
    ["Perfil", "Photo (PNG, JPG or WebP, 256 px clipping), name and e-mail of global git, warning when exchanging email, data from this terminal (machine, terminal, since); Discard and Save on git", "profile.tsx"],
    ["Interface", "Language (English, Spanish) and Code Theme (Cursor Dark, GitHub Dark, One Dark Pro, Monokai)", "shell.tsx, prefs.ts (lang, codeTheme)"],
    ["Modelos", "Where to save (only for me or time on git), Automatic mode, Fixed or Per step, model per step with the suggested, available models tested and Test again", "models.tsx"],
    ["Fluxo dos agentes", "Start refinement when creating a card and Follow with agents after approving; neither approves anything for you", "prefs.ts (startOnCreate, autoContinue)"],
  ]} />,
  popovers: () => <Table columns={["Popover ou modal", "Abre por", "Decision"]} rows={[
    ["Menu Novo", "+ da rail (C e S)", "Two large options with shortcut; the + repeats the last."],
    ["Menu do projeto", "nome do projeto na barra superior", "Projects abertos com caminho e branch; pasta sumida fica desligada; Ver todos os projetos no fim."],
    ["Detalhes do card", "card title", "Size, sprint, branch, creation, step, cost and folder in a 2 column grid."],
    ["Update", "Rail Update icon", "Version, novelties, last check and origin; Update is violet and Check is neutral contour."],
    ["Doctor e Notifications", "barra superior", "They're in Doctor, Notifications and Upper Bar."],
  ]} />,
  arquivos: () => <>{<>
        <Text>Rotas /p/:pid/files e /p/:pid/files?panel=git. Today: pages/Files.tsx, components/git.tsx, diff.tsx e commit.tsx. Explorador de 290 px à esquerda e o arquivo ou o diff à direita.</Text>
        <Table columns={["Decision", "Por quê"]} rows={[
          ["Arquivos e Git como duas abas do mesmo painel", "The number of the Git tab counts the changes, in state blue."],
          ["Letras de estado em uma coluna fixa", "The green (new), blue M (modified) and red D (delete), always aligned to the right of the tree and git."],
          ["Commit is amber when there are changes Nossos", "The item awaits you, just like the card. No changes, the button is disabled and neutral."],
        ]} />
      </>}</>,
  sessoes: () => <>{<>
        <Text>Routes /p/:pid/sessions and houve/:pid/sessions/:id. Today: pages/sessions. tsx and components/chat.tsx. Three fixed panels: sessions (260 px), code and chat (380 px).</Text>
        <Table columns={["Decision", "Por quê"]} rows={[
          ["Citar linhas vira um chip no chat", "Clicking on line numbers marks the stretch in violet and the limit.py:7\u201310 chip enters the message."],
          ["New noutras explains in 3 steps and gives examples", "Replace the current HowItWorks with three cards of equal height."],
          ["Commit pendente aparece dentro da conversa", "Em âmbar, com o atalho para a aba Git."],
        ]} />
      </>}</>,
  conhecimento: () => <>{<>
        <Text>Route /p/:pid/knowledge. Today: pages/knowledge. Tsx. Suggestions from the agent on top and what is already worth in tables by type.</Text>
        <Table columns={["Decision", "Por quê"]} rows={[
          ["Suggestions in an amber panel with evidence", "Each suggestion shows why and the files and lines supporting it; Accepting is amber because it depends on you."],
          ["ADRs, Rules and Memoirs as tabs to count", "Cada tipo tem a sua tabela com colunas fixas e o escopo em que vale."],
          ["Replaced ADR remains visible, scratched", "An ADR is never erased, and the new one points to the old one."],
        ]} />
      </>}</>,
  terminal: () => <>{<>
        <Text>Routes /terminal and /terminal?view=journal. Today: pages/Terminal.tsx. Shell tabs per project, split in two, and the command log.</Text>
        <Table columns={["Decision", "Por quê"]} rows={[
          ["Terminals and Diary as two views of the same screen", "Cada aba mostra o projeto e o comando, com o ponto de estado: azul rodando, verde saiu 0, vermelho falhou."],
          ["Table diary with 340 px lateral detail", "Output, folder and duration without leaving the list; Running again opens in a terminal."],
          ["Closing a running terminal asks for confirmation", "Close to command; the stop button is neutral border with red icon, as in previous batches."],
        ]} />
      </>}</>,
  naoencontrado: () => <>{<>
        <Text>Any /p/:pid route when the project no longer exists. Today: The Empty of App.tsx, with a link to Projects.</Text>
        <Table columns={["Decision", "Por quê"]} rows={[
          ["Distinguir pasta movida de link quebrado", "Moved folder offers Find folder (violet, setup action); broken link lists your projects."],
          ["Tranquilizar sobre os dados", "The cards stay in the repository, so the text says nothing was lost."],
        ]} />
      </>}</>,
  conexao: () => <Table columns={["Caso", "Today no app", "Proposta"]} rows={[
    ["No Connection", "Barra de status troca ao vivo por offline", "Red warning on top, with Try\u00f3lico now and count next try"],
    ["Reconectando", "Nada", "Aviso azul (status) com a tentativa atual; some sozinho"],
    ["Invalid key (403)", "As chamadas falham com missing or wrong token", "Own screen that explains and has the terminal link opened"],
    ["App sem build", "English page of the server. py", "Mesma tela de erro, em português, com o comando"],
    ["Loading projects", "Carregando… num Empty", "Esqueleto da home"],
  ]} />,
};

export default function App() {
  useEffect(() => { const h = typeof location !== "undefined" ? location.hash.slice(1) : ""; if (h) { const t = setTimeout(() => goTo(h), 400); return () => clearTimeout(t); } return undefined; }, []);
  return (
    <Page title="Orch Studio · Proposta de telas" width="wide" summary="All the canvases of the Orchid Studio in one place, in the new pattern: foundations, inventory and each screen with its states, what has changed and decisions.">
      <style>{CSS + TB_CSS + DS_CSS + LG_CSS + SG_CSS + FF_CSS + PC_CSS + DOC_CSS + ".spec{margin-top:12px;border:1px solid #2e3860;border-radius:12px;padding:10px 14px}.spec>summary{cursor:pointer;font-weight:600}"}</style>
      <FloatingIndex />
      <Section heading="Como usar esta proposta" id="s-topo">
        <Anchor id="topo" />
        <Callout lead="One Page Only">Adds home, inventory and five lots. Each screen has the status selector, what has changed and the decisions; only the screen that is inbrigaded is rendered. The Index button in the corner leads to any screen.</Callout>
        <Dark><IndexList /></Dark>
        <Text>Approval status:</Text>
        <Legend />
      </Section>
      <Section heading="Fundamentos · Cores e tipografia" id="s-f-cores">
        <Anchor id="f-cores" /><div className="om" style={{ marginBottom: 10, background: "transparent" }}><ApprChip a="aprovada" /></div>
        <Swatches />
        {<>
        <Text>A color by meaning, that doesn't change with value. Zero remains in the color of meaning. Design and card cards become neutral; only the state gains color. The column Clear theme is the token for when the app has clear theme; mockups always get dark.</Text>
        <Table columns={["Significado", "Onde aparece", "Dark (number and text)", "Escuro (ponto e barra)", "Tema claro"]} rows={[
          ["Attention: wait for you", "KPI Esperam você e Needs you, contador da fila, badge do rail, ponto do sino, coluna Needs you", "#f5c46a", "#f5a524", "#b45309"],
          ["Finished or healthy", "Shipped, testes todos passando, doctor em dia, coluna Shipped", "#86efac", "#4ade80", "#15803d"],
          ["Erro ou falha", "Doctor mandatory pending, unresponsive server, failing tests", "#fca5a5", "#f87171", "#b91c1c"],
          ["Status informativo: rodando", "Agentes trabalhando, Agora, Ao vivo, barra de status", "#93c5fd", "#60a5fa", "#1d4ed8"],
          ["Totais e neutros", "Cards em andamento, In staging, Ready to continue, Custo de IA, sparklines, barra da sprint", "#f7f8fc", "#8a93b8", "#0f172a / #64748b"],
          ["Primary action and preparation", "main buttons, setup, update progress and code reading", "#e3e7f3", "#8b7bff → #5b6cff", "#6d28d9"],
        ]} />
      </>}
        {<>
        <Text>The texts of the cards already passed at least WCAG, but labels and metadata were medium gray, at 12 px and normal weight, and the bottom of the card was almost not separated from the bottom of the page (1.06:1). The result seemed erased. The correction lightens the text tones, increases the weight and better separates the card surface. Contrast ratios calculated against the actual card background.</Text>
        <Table columns={["Token", "Antes", "Depois", "Uso"]} rows={[
          ["Card surface", "#0d1224 (1.06:1 vs page)", "#151c36 (1.18:1 vs page)", "Cards, KPIs, queue, side panel"],
          ["Borda do card", "#1b2240 (1,27:1)", "#2e3860 (1,74:1)", "Contorno sutil dos cards"],
          ["Primary text", "#eef0f7 · 16,33:1", "#f7f8fc · 15,81:1", "Titles and numbers, weight 650\u2013700"],
          ["Secondary text", "#d3d7e6 · 12,96:1", "#e3e7f3 · 13,58:1", "Texto de apoio, itens de atividade"],
          ["Labels", "#a3a9c2 · 7,98:1, peso normal", "#c5cbe0 · 10,38:1, peso 500", "Metric labels, project subtitle, inactive chips"],
          ["Metadados", "#7c84a3 · 5,04:1 (4,49:1 no card com tint âmbar)", "#b4bcd6 · 8,88:1 (7,81:1 no card com tint)", "Datas, caminho da pasta, textos auxiliares"],
          ["Delta de custo em alta", "#f472b6 · 7,02:1", "#f9a8d4 · 9,25:1", "Cost change"],
          ["Iniciais nos badges", "branco sobre verde 1,74–3,30:1; azul 2,54–5,17:1; violeta 3,29–4,17:1", "verde 5,02–7,13:1; azul 4,63–6,70:1; violeta 4,54–6,14:1", "Badges com as iniciais do projeto, gradiente mais escuro"],
        ]} />
        <Text>Obras. Hi corrigidorarchy later: card title Adicionar px weight 650 in primary; numbers 24–28 px weight 700 with tabular-nums; labels 12 px weight 500; metadata 12 px in tertiary tone, now readable. The state colors (amber, blue, green, lilac) continue above 8:1 on the new surface.</Text>
      </>}
      </Section>
      <Section heading="Reasons \u00b7 Icons" id="s-f-icones">
        <Anchor id="f-icones" /><div className="om" style={{ marginBottom: 10, background: "transparent" }}><ApprChip a="alterada" /></div>
        {<>
        <Text>Single system designed for the fornecimento app: 1.5 px dash in viewBox 24, rounded tips and junctions and rounded corners in shapes. Terminal continues exactly as it was approved; the others were redesigned. Open icon buttons follow with white background and #4338ca icon.</Text>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(132px, 1fr))", gap: 10 }}>
          {[
            { icon: <Ico n="folder" s={44} />, name: "Projects", where: "Rail" },
            { icon: <Ico n="home" s={44} />, name: "Home e cards", where: "Rail do projeto" },
            { icon: <Ico n="flag" s={44} />, name: "Sprints", where: "Rail do projeto" },
            { icon: <Ico n="filecode" s={44} />, name: "Arquivos", where: "Rail do projeto" },
            { icon: <Ico n="chat" s={44} />, name: "Sessions", where: "Rail do projeto" },
            { icon: <Ico n="book" s={44} />, name: "Conhecimento", where: "Rail do projeto" },
            { icon: <Ico n="plus" s={44} />, name: "Novo", where: "Rail do projeto" },
            { icon: <Ico n="update" s={44} />, name: "Update", where: "Rail" },
            { icon: <Ico n="term" s={44} />, name: "Terminal (mantido)", where: "Rail" },
            { icon: <Ico n="search" s={44} />, name: "Busca", where: "TopBar" },
            { icon: <Ico n="bell" s={44} />, name: "Notifications", where: "TopBar" },
            { icon: <Ico n="gear" s={44} />, name: "Settings", where: "TopBar" },
            { icon: <svg width={44} height={44} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6.5h16" /><path d="M4 12h16" /><path d="M4 17.5h16" /><circle cx="9" cy="6.5" r="2" fill="#0b1020" /><circle cx="15" cy="12" r="2" fill="#0b1020" /><circle cx="10.5" cy="17.5" r="2" fill="#0b1020" /></svg>, name: "Filtros", where: "Barras" },
            { icon: <LegendIcon size={44} open={false} />, name: "Legenda", where: "Barras" },
            { icon: <Ico n="grip" s={44} />, name: "Simular arrasto", where: "Barra do kanban" },
            { icon: <Ico n="grid" s={44} />, name: "Grade / quadro", where: "Barras" },
            { icon: <Ico n="list" s={44} />, name: "Lista", where: "Barras" }
          ].map((it) => (
            <div key={it.name} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: "18px 8px 12px", borderRadius: 12, border: "1px solid #2e3860", background: "#0b1020", color: "#e3e7f3" }}>
              <span style={{ display: "grid", placeItems: "center", height: 48 }}>{it.icon}</span>
              <b style={{ fontSize: 12.5, fontWeight: 600, color: "#f7f8fc", textAlign: "center" }}>{it.name}</b>
              <span style={{ fontSize: 11.5, color: "#b4bcd6", textAlign: "center" }}>{it.where}</span>
            </div>
          ))}
        </div>
        <Text>Doctor: icon-only button, 36 px, with the status point in the corner. Green with soft glow when everything is up, amber with counting when there are warnings and red with counting when there is error. The tooltip says the status, and the click opens the checks.</Text>
        <div className="om" style={{ display: "flex", flexWrap: "wrap", gap: 12, padding: 16, borderRadius: 12, border: "1px solid #2e3860", background: "#0b1020", color: "#e3e7f3", position: "relative" }}>
          {([{ s: "ok", n: "Healthy", d: "Green spot, no number" }, { s: "warn", n: "Avisos", d: "Ponto âmbar com a contagem" }, { s: "bad", n: "Erro", d: "Ponto vermelho com a contagem" }] as { s: DocState; n: string; d: string }[]).map((it) => (
            <div key={it.s} style={{ flex: "1 1 180px", display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", borderRadius: 10, border: "1px solid #2e3860", background: "#151c36" }}>
              <DoctorButton state={it.s} open={false} onToggle={() => undefined} say={() => undefined} />
              <div><div style={{ fontSize: 13, fontWeight: 650, color: "#f7f8fc" }}>{it.n}</div><div style={{ fontSize: 12, color: "#b4bcd6" }}>{it.d}</div><div style={{ fontSize: 12, color: "#c5cbe0" }}>Tooltip: “{DOC_INFO[it.s].tip}”</div></div>
            </div>
          ))}
        </div>
      </>}
        <Text>New inbsfazendon this round, in the same dash (1.5 px, viewBox 24, rounded tips): the icons that the batch screens used from another library were redesigned, and entered the account menu and notifications.</Text>
        <NewIcons />
      </Section>
      <Section heading="Fundamentos · Barra superior" id="s-f-barra">
        <Anchor id="f-barra" /><div className="om" style={{ marginBottom: 10, background: "transparent" }}><ApprChip a="aprovar" /></div>
        <Callout lead="Proposal for a new approval">The group on the right of the top bar has gained a unique pattern, applied on all screens, including the approved home and project screen.</Callout>
        <TopBarSpec />
        <Table columns={["Regra", "Default"]} rows={[
          ["Ordem", "Doctor · Notifications · Settings | Conta. Status primeiro, depois o que pede você, depois ajustes; a conta fica isolada depois de um divisor."],
          ["Space", "4 p agricultura between the buttons; 1 \u00d7 20 px splitter with 6 px on each side; 32 px avatar on a target of 36."],
          ["Buttons", "Only icon, ghost, target 36 px, icon 20 px, radius 10. Hover #ffff12; focus with 2 px ring #c5cbe0 and 2 px off; open with white background and icon #4338ca."],
          ["Badges", "8 px point for status (Doctor in day, update). Number for count: minimum 16 px, 10 px weight 700, upper right corner, 2 px bottom color ring, up to 9+. Red if there is error among unread ones, but amber; only unread warnings without action: neutral point."],
          ["Tooltip", "Nome e atalho: Doctor G D, Notifications G N, Settings ⌘ ,, Conta G P. Some quando o popover abre."],
          ["Popover or navigation", "Doctor and Notifications open popover; Viewing all leads to the Notifications screen. Settings opens direct dialogue. The avatar opens the account menu."],
          ["Menu da conta", "Nome e e-mail do git, Perfil, Settings, Tema (Escuro, Claro, Sistema) e Sign out."],
        ]} />
        <Table columns={["Referência", "O que adotamos"]} rows={[
          ["Linear", "Two-key shortcuts to go to the inbox (G then I): here G N, G D and G P."],
          ["GitHub", "Avatar menu with shortcuts for appearance and settings: Theme and Settings in the account menu."],
          ["Vercel", "Count on the bell and mark as read in the popover itself."],
          ["Slack", "Number count of non-ceilings; the photo leads to preferences (Profile)."],
          ["Figma", "Bell that opens notifications in a popover and theme in the account menu."],
          ["Notion", "Red numeric Badge when urgent; warning types explained on a screen itself."],
        ]} />
      </Section>
      <Section heading="Fundamentos · Componentes" id="s-f-componentes">
        <Anchor id="f-componentes" /><div className="om" style={{ marginBottom: 10, background: "transparent" }}><ApprChip a="aprovar" /></div>
        <Text>A single set of components in the code of this Page: each screen uses these same components without copies per section. Pass the mouse and use Tab to see hover and focus; examples with the state name show how it looks.</Text>
        <ComponentCatalog />
        <Text>O que foi unificado:</Text>
        <Table columns={["Family", "Antes", "Depois", "Telas afetadas"]} rows={[
          ["Buttons", "6 variations: bs with 34, 36 and 38 px; Btn of lots with 34 px; om-up2 of 38 px; New 38 px project with radius 12", "Button: primary, you, neutral, ghost e destructive, em 36 ou 32 px", "Todas"],
          ["Icon Buttons", "4: 34 px om-ib on CSS, 36 px inline on bar, duplicated ibtn on project screen, loose buttons on home", "IconButton de 36 (ou 32) px e o grupo TopActions", "Todas"],
          ["Grupo da barra superior", "3 montagens diferentes (home, projeto, lotes), com e sem Doctor", "Single TopBar with TopActions", "Todas"],
          ["Segmentados", "2: SegGroup e ox-seg dos lotes", "SegmentedControl (SegGroup)", "Lotes"],
          ["Busca e filtros", "4 campos soltos (arquivos, projetos, comandos, tracker)", "FilterField com Filtros e tokens", "Novo card, Arquivos, Terminal"],
          ["Chips", "4: Rounded Pill, pj-type, TypeChip in 2 versions", "StatusChip e TypeChip", "Todas"],
          ["Cards com faixa", "2: KPI com faixa (home e projeto) e Kpi sem faixa (lotes)", "Card com faixa de 3 px", "Lotes"],
          ["Toasts", "3 blocos inline (shell do projeto, shell global, telas aprovadas)", "Toast", "Todas"],
          ["Vazio e esqueleto", "2 + 2 (Emptylhou and Skel of lots, versions of approved screens)", "EmptyState e Skeleton", "Lotes e novas"],
          ["Avatar", "34 px on the bar and 32 px on the footer of Settings", "Avatar de 32 px (64 px no Perfil, tamanho nomeado)", "Todas"],
          ["Notifications", "Own popover in batches and be pegandole without counting", "Popover do sino em TopActions e a tela Notifications", "Todas"],
          ["Menus", "New menu and menu with own styles", "Popover e itens de menu de 36 px (menu da conta e menu do projeto)", "Barra superior, Popovers"],
        ]} />
        <Text>Audit result: 12 families had 38 variations; 14 components remained with named variants (Button with 5 variants and 2 sizes, IconButton with 2 sizes). They continue as they are, because they are from one screen: the large dialog of Settings, the rail update panel and the Caption and Doctor popovers, which were already the same on both approved screens.</Text>
      </Section>
      <Section heading="Screen Inventory" id="s-inventario">
        <Anchor id="inventario" />
        <Text>All screens, in the order of the stream, crossed with the real app (web/src/ui and the orchid serves, read only). Click a line to go to the screen. The About dialog was removed on purpose.</Text>
        <Inventory />
      </Section>
      {SCREENS.map((s, i) => <Section key={s.id} heading={(i + 1) + ". " + s.name} id={"s-tela-" + s.id}>
        <Anchor id={"tela-" + s.id} />
        <ScreenMeta s={s} i={i} />
        <Lazy h={s.h || 900}>{s.el()}</Lazy>
        {EXTRA[s.id] ? EXTRA[s.id]() : null}
      </Section>)}
      <Section heading="Open decisions" id="s-duvidas">
        <Table columns={["Tela", "Doubt", "O que propus"]} rows={[
          ["Barra superior", "Sign out no menu da conta", "The app has no login: Sign out deletes the key for this session in the browser and returns to the key screen. If it doesn't make sense, the item leaves."],
          ["Barra superior", "Atalhos G N, G D e G P", "They're new. If they conflict with the home G (grade and list), we switch to another key."],
          ["Home", "Aprovar direto da fila", "I recommend no: the queue only opens the revision."],
          ["Home", "Moeda do custo", "Mostrar em US$ ou em R$."],
          ["Home", "Novo projeto", "Create from scratch and clone repository enter the New project."],
          ["Review", "Abas Achados e Commits", "They have entered the overview and guided review; if you use too much, they come back as sections."],
          ["Novo card", "Origem do tracker", "I showed the search with example ids; there is no tracker connected to the orchid."],
          ["Popovers", "Detalhes do card", "Entendi como o resumo do card (tamanho, sprint, branch, custo)."],
          ["Notifications", "Entregue (verde)", "Today the app does not warn deliveries; ask for an extra event in the orchid serves."],
          ["Conhecimento", "Memories", "No real examples in the orchid; the tab appears only with the count."],
          ["Project not found", "Localizar a pasta", "You need an endpoint that looks for the repository through the remote; without it, they stay Back and Remove from the list."],
          ["Connection", "Tentar de novo com a chave salva", "It depends on keeping the session key in the browser; if you don't want it, just the explanation."],
        ]} />
      </Section>
      <Section heading="For code" id="s-codigo">
        {<>
        <Table columns={["Arquivo", "Change"]} rows={[
          ["web/src/ui/pages/Projects.tsx", "The orchestra page only. Extract to `ui/components/projects/`: `AttentionQueue`, `KpiStrip`, `ProjectToolbar`, `ProjectCard`, `ProjectRow`, `StartChecklist`, `ActivityPanel`, `ProjectsEmpty`. Remove `notch()` and `useSize` (cut SVG border): Pure CSS solves."],
          ["web/src/ui/styles.css (bloco “projects”)", "Trocar `.pcard.hot` (preenchimento) por acento lateral; remover `.pcard-shape` e `.pcard-open`; novos blocos para fila, KPIs e painel; reutilizar `--you`, `--agent`, `--ok`, `--violet`."],
          ["web/src/domain/project.ts", "Manter `projectState`; adicionar `stateTags()` com todos os estados de um projeto e `attentionOf()`."],
          ["web/src/domain/card.ts", "Reusar `pendingDecision`, `PHASE_LABEL` e `decisionLabel` na fila, sem duplicar textos."],
          ["application/studio.ts e store.ts", "Novos `loadAttention()` e `attention: AttentionItem[]`; flag `projectsLoaded`."],
          ["infrastructure/http.ts e schemas.ts, mais orch serve (Python)", "Novo `GET /api/attention` com `{ pid, card, title, type, phase, ask, since }`. Em `ProjectSummary`: `lastActivityAt`, `live: { card, text } | null` e `doctorPending`."],
          ["ui/components/shell.tsx", "`Palette` wins decisions and filters; badge of decisions in Rail Projects item (today only appears within a project); `StatusBar` keeps adding."],
          ["ui/words.ts e ui/i18n/pt, en, es", "Novas chaves: “Esperando você”, “Atividade recente”, “Preparar projeto”, “Revisar em sequência”."],
          ["web/test", "\u2018stateTags\u2019 locomotiva and \u2018attentionOf\u2019 tests in domain. test.ts and a projects-screen.test.ts in the pattern of sprints-screen.test.ts."],
        ]} />
      </>}
        {<>
        <Table columns={["Dado", "Fonte hoje", "Falta"]} rows={[
          ["Cards do quadro", "GET /api/projects/:pid/cards e SSE em /stream", "nada"],
          ["Decisions", "pendingDecision(card) no front", "age of decision (since waiting)"],
          ["Doctor", "GET /api/projects/:pid/health", "nada"],
          ["Sprint do dia", "sprints. json and table sprints index", "dia da sprint no /summary"],
          ["Agora", "card.live e SSE agent", "last short text action"],
          ["Custo e tokens", "soma de card.cost no front", "nada"],
          ["Split version", "GET /api/session (VERSION 2.12.0)", "nada"],
        ]} />
      </>}
      </Section>
      <Section heading="What came out of unification" id="s-removido">
        <Table columns={["Content", "Por quê"]} rows={[
          ["Tela Preparar projeto (lote 2)", "Duplicava o estado Preparando da tela do projeto."],
          ["Notifications dentro de Popovers e modais (lote 3)", "Viraram a tela Notifications e o popover do sino."],
          ["Section About Settings and the About Dialogue", "Removed purposely; version in the footer of Settings and in the update panel."],
          ["Repeated design screen behind the Doctor and modals", "It is only as background weaned; the screen itself is in Design and frame."],
          ["Shared components of each batch and inventory components", "Replaced by the single catalogue in Fundamentals \u00b7 Components."],
          ["Stack found, Diagnostic of the current screen (home and project), Principles, Redesign Order, Adjustments of this round and Next steps", "Draft or over: already have turned the screens and decisions of this Page."],
          ["Copies of component code in the seven Pages", "One copy only here; the old Pages have become shortcuts to this one."],
        ]} />
      </Section>
    </Page>
  );
}

