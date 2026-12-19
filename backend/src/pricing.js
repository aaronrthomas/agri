export function charge(ratePaise, unit, {hours=0,acres=0,days=0}={}) {
 const units={HOUR:hours,ACRE:acres,DAY:days};
 const q=units[unit];
 if(!Number.isSafeInteger(ratePaise)||ratePaise<0||!Number.isFinite(q)||q<0) throw Error('Invalid price or quantity');
 return Math.round(ratePaise*q);
}
export function refund(depositPaise,damagePaise){
 if([depositPaise,damagePaise].some(n=>!Number.isSafeInteger(n)||n<0))throw Error('Invalid deposit');
 return Math.max(0,depositPaise-damagePaise);
}
