
// Keyboard focus reveals the icon's action without adding toolbar text.
document.addEventListener?.("focusin",e=>{let b=e.target?.closest?.("button[data-icon]"),tip=$("keyboardTip");if(!b||!b.matches?.(":focus-visible"))return;tip.textContent=b.getAttribute("aria-label")||b.title;tip.style.display="block";let r=b.getBoundingClientRect(),tr=tip.getBoundingClientRect();tip.style.left=Math.max(5,Math.min(window.innerWidth-tr.width-5,r.left))+"px";tip.style.top=(r.bottom+tr.height+8<window.innerHeight?r.bottom+5:r.top-tr.height-5)+"px"});
document.addEventListener?.("focusout",()=>{$("keyboardTip").style.display="none"});
updateProjectUI();tabTo("layer");finishBoot();refreshAIConnection();
window.addEventListener("focus",refreshAIConnection);
