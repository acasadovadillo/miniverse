// A neighbour's shop: buying what they sell and selling them what you carry.
import { ITEMS, TIERS, LEGACY_ITEMS, clothesText } from '../items.js';
import { DYES } from '../looks.js';
import { FITS, FITTED, cutOf } from '../clothing.js';
import { STATIONS } from '../recipes.js';
import { BUILDABLE, PLANS } from '../buildables.js';
import { HOUSE_PLANS, WORKS_ON, housePlan, planCost, footprintIcon } from '../houseplans.js';
import { SHOPS, priceOf, buyPrice, stackPrice, resaleCap, ROSA_DISCOUNT } from '../economy.js';
import { tracked, spoiled } from '../catch.js';
import { catchMark, catchText } from './catchmark.js';
import { itemIconUrl } from '../art/items.js';
import { animalSprite, ANIMALS } from '../art/farm.js';
import { raceStats, racesOff } from '../horsebreeds.js';
import { statBars } from './horsecard.js';
import { horseIconUrl } from '../three/icons.js';
import { Audio } from '../audio.js';
import { hud } from './hud.js';
import { t, fmt, has } from '../i18n.js';
import { shopBuys } from '../bizrules.js';
import { stockLeft, bought } from '../pharmacystock.js';
import { PEOPLE } from '../neighbors.js';
import { CharacterPreview } from '../three/preview.js';
import { CLOTHES_ON } from '../clothesshop.js';
import { festivalOn } from '../festivals.js';

const $ = id => document.getElementById(id);
// The dyes a garment can be had in at the fitting, besides its own (indices of looks.js DYES; the rest, dyeing it oneself)
const SHOP_DYES = [0, 3, 4, 5, 8, 10, 14, 17];

export function initShopUI(game, { onClose }) {
  let shop = null, tab = 'buy', note = '';
  // (in creative everything is had for nothing, and nothing is sold: what one has never runs out)
  const purse = () => (game.admin ? Infinity : game.money), pay = n => { if (!game.admin) game.addMoney(-n); };
  // (Rosa's discount, and the village's reputation: reputation.js; selling, the reputation only)
  const discount = id => (shop === 'rosa' && game.neighbors.flags.descuento ? 0.9 : 1) * (game.rep?.buyFactor() ?? 1) * (game.places?.shopFactor?.(shop, id) ?? 1);   // (a hamlet's own prices, and of that thing: explore.js, hamletlife.js)
  // (and never as much as the least it can be bought for at a stall, with your discounts: economy.js resaleCap; ?reventa=0, as before)
  const sellPrice = (id, s) => { const p = s ? stackPrice(s) : priceOf(id); return p ? resaleCap(id, Math.max(1, Math.round(p * (game.rep?.sellFactor() ?? 1) * (game.places?.sellFactor?.(shop, id) ?? 1))), s, game.rep?.buyFactor() ?? 1, game.neighbors.flags.descuento ? ROSA_DISCOUNT : 1) : 0; };

  // (a shop that has bought a lot of the same lately pays less for the next one: glut.js; ?saturar=0, as before)
  const glut = () => game.glut ?? null;
  const unitNow = (id, p) => glut()?.unit(shop, id, p) ?? p;
  const glutNote = id => (glut()?.glutted(shop, id) ? (PEOPLE[shop]?.name ? t('shop.glut', { name: PEOPLE[shop].name }) : t('shop.glut_here')) : '');

  function stock() {
    // (a festival's costumes only while it lasts, and only its own: festivals.js)
    const s = SHOPS[shop], season = game.days.season, feast = festivalOn()?.id;
    return s.stock.filter(e => (!e.seasons || e.seasons.includes(season)) && (!e.feasts || e.feasts.includes(feast)) && (e.animal || (e.refill ? !!ITEMS[e.gives] && !!ITEMS[e.refill] : e.horse ? !racesOff() : e.house ? WORKS_ON && !!HOUSE_PLANS[e.house] : e.plan ? PLANS.has(e.plan) : ITEMS[e.id] && !LEGACY_ITEMS[e.id])));   // (what is now built is not sold, it is no longer an item: its plan is sold)
  }
  const animalIcon = type => animalSprite(type, 0).toDataURL();

  function row(icon, name, sub, actions) {
    const el = document.createElement('div');
    el.className = 'sh-row';
    el.innerHTML = `<img alt="" src="${icon}"><div><b>${name}</b><small>${sub}</small></div>`;
    el.querySelector('small').title = el.querySelector('small').textContent;   // (the line is cut with … when long: the whole of it on hover)
    for (const [label, fn, ok] of actions) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn'; b.textContent = label; b.disabled = !ok;
      b.onclick = () => { fn(); render(); };
      el.append(b);
    }
    $('sh-list').append(el);
    return el;
  }

  // ---------- the fitting (clothesshop.js; ?tiendaropa=0: none, as before) ----------
  // A garment tried on before it is bought: you in 3D (three/preview.js, the inventory's figure) wearing what you have on with
  // that piece in its place, turning slowly (or dragged round). Nothing is worn or paid until Buy. One preview for the whole
  // game, made the first time (a WebGL context); its loop runs only while the fitting is shown
  let fit = null, fitter = null, fitCanvas = null, fitAngle = 0.4, fitDrag = null, fitLast = 0, fitLoop = false;
  function fitView() {
    if (!fitCanvas) {
      fitCanvas = document.createElement('canvas');
      fitCanvas.style.cssText = 'flex:none;touch-action:none;cursor:grab;border-radius:4px;background:rgba(0,0,0,.22)';
      fitCanvas.addEventListener('pointerdown', e => { fitDrag = e.clientX; fitCanvas.setPointerCapture(e.pointerId); });
      fitCanvas.addEventListener('pointermove', e => { if (fitDrag === null) return; fitAngle += (e.clientX - fitDrag) * 0.012; fitDrag = e.clientX; });
      for (const ev of ['pointerup', 'pointercancel']) fitCanvas.addEventListener(ev, () => { fitDrag = null; });
      try { fitter = new CharacterPreview(fitCanvas); fitter.walk = false; fitter.lateBody = true; } catch { fitter = null; }
    }
    // (sized to the screen each time: a phone held sideways has little height)
    fitter?.resize(150, Math.round(Math.max(170, Math.min(260, innerHeight * 0.45))));
    return fitCanvas;
  }
  // What is tried on, as a stack's own (inventory.js extraOf): its colour and, bought close or loose, its cut
  const fitExtra = () => ({ color: fit.color, ...(fit.cut !== 'normal' && FITTED.has(fit.id) && { fit: fit.cut }) });
  function tryOn(id, price, color = ITEMS[id]?.dye, cut = 'normal') {
    const base = game.appearance?.(), def = ITEMS[id];
    if (!base || !def?.wear) return;
    fit = { id, price, color, cut };
    const it = { id, ...fitExtra() }, f = cutOf(it);
    fitView();
    const wear = { ...base.wear, [def.wear]: { id, color, ...(f && { f }) } };
    // (a close or loose one is looked at with nothing over it: it would hide the cut)
    if (f && def.wear !== 'outer') { delete wear.outer; if (def.wear === 'torso') delete wear.encima; }
    fitter?.setLook({ ...base, wear });
    note = t('shop.fit.note', { item: def });
    if (!fitLoop) { fitLoop = true; requestAnimationFrame(fitSpin); }
  }
  function fitSpin(ts) {
    if (!fit || game.mode !== 'shop' || !fitter) { fitLoop = false; fit = game.mode === 'shop' ? fit : null; return; }
    if (fitDrag === null) fitAngle += Math.min(0.05, (ts - fitLast) / 1000 || 0) * 0.35;
    fitLast = ts;
    fitter.setAngle(fitAngle);
    fitter.render(ts);
    requestAnimationFrame(fitSpin);
  }
  function choices(label, list) {
    const row = document.createElement('div'), s = document.createElement('small');
    row.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin:0 0 7px';
    s.textContent = label; s.style.cssText = 'flex:none;min-width:48px;margin:0';
    row.append(s);
    for (const c of list) {
      const b = document.createElement('button');
      b.type = 'button'; b.title = c.text; b.setAttribute('aria-label', c.text); b.setAttribute('aria-pressed', c.on);
      if (c.swatch) b.style.cssText = `width:24px;height:24px;padding:0;border-radius:4px;cursor:pointer;background:${c.swatch};border:2px solid ${c.on ? '#fff' : 'rgba(0,0,0,.45)'}`;
      else { b.className = 'btn'; b.textContent = c.text; b.style.opacity = c.on ? '1' : '.6'; }
      b.onclick = () => { if (!c.on) c.run(); render(); };
      row.append(b);
    }
    return row;
  }
  function renderFit() {
    const def = ITEMS[fit.id], price = fit.price, clothes = clothesText(def), box = document.createElement('div');
    // (back to the list, first: on a phone the fitting's own buttons may be below the fold)
    const back = document.createElement('button');
    back.type = 'button'; back.className = 'btn sh-back'; back.textContent = t('shop.fit.list');
    back.style.cssText = 'align-self:flex-start;width:auto;margin:0 0 4px;padding:4px 12px;font-size:15px';
    back.onclick = () => { fit = null; note = ''; render(); };
    $('sh-list').append(back);
    box.className = 'sh-row'; box.style.alignItems = 'flex-start';
    box.append(fitView());
    const info = document.createElement('div');
    info.innerHTML = `<b></b><small></small><p style="margin:6px 0;font-size:13px;color:var(--dim)"></p>`;
    info.querySelector('b').textContent = def.name;
    info.querySelector('small').textContent = `${fmt.money(price)}${clothes ? ` · ${clothes}` : ''}`;
    info.querySelector('p').textContent = def.desc || '';
    // (its colour and its cut, at the same price: tried on at once, nothing else changes)
    if (!def.noDye) info.append(choices(t('shop.fit.colour'), [def.dye, ...SHOP_DYES.map(i => DYES[i]).filter(c => c !== def.dye)].map(c => ({ swatch: c, text: DYES.includes(c) ? t('dye.' + DYES.indexOf(c)) : t('shop.fit.own_colour'), on: c === fit.color, run: () => tryOn(fit.id, price, c, fit.cut) }))));
    if (FITTED.has(fit.id)) info.append(choices(t('shop.fit.cut'), FITS.map(c => ({ text: t('clothes.fit.' + c), on: c === fit.cut, run: () => tryOn(fit.id, price, fit.color, c) }))));
    const btns = document.createElement('div');
    btns.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px';
    for (const [label, fn, ok] of [
      [t('shop.fit.buy', { price }), () => { if (buy(fit.id, price, 1, fitExtra())) fit = null; }, purse() >= price],
      // (and on at once: the new one, not a worn one of the same already in the bag)
      [t('shop.fit.buy_wear', { price }), () => { const id = fit.id, x = fitExtra(); if (!buy(id, price, 1, x)) return; fit = null; const S = game.inv.slots; let i = S.findIndex(q => q?.id === id && !q.tear && !q.soil && q.color === x.color && q.fit === x.fit); if (i < 0) i = S.findIndex(q => q?.id === id); if (i >= 0 && game.inv.wear(i)) note = t('shop.fit.worn', { item: def }); }, purse() >= price],
      [t('shop.fit.list'), () => { fit = null; note = ''; }, true],
    ]) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn'; b.textContent = label; b.disabled = !ok;
      b.onclick = () => { fn(); render(); };
      btns.append(b);
    }
    info.append(btns);
    box.append(info);
    $('sh-list').append(box);
  }

  function render() {
    if (!shop || !SHOPS[shop]) return;
    // (the title from the language files when the shop has one, shop.title.<id>: Marta's, Plan E §4.4; else its own)
    $('sh-title').textContent = has(`shop.title.${shop}`) ? t(`shop.title.${shop}`) : SHOPS[shop].title ?? '';
    hud.coins($('sh-money'), game.money);
    document.querySelectorAll('[data-shtab]').forEach(b => b.classList.toggle('on', b.dataset.shtab === tab));
    $('sh-note').textContent = note || game.rep?.shopNote() || game.places?.shopNote?.(shop) || '';   // (why the prices are not the usual ones, until something else is said)
    $('sh-list').textContent = '';
    if (fit && tab === 'buy') { renderFit(); return; }
    if (tab === 'buy') {
      for (const e of stock()) {
        const price = Math.round((e.price ?? (e.house ? HOUSE_PLANS[e.house].price : buyPrice(e.id))) * discount(e.id));
        if (e.house) {   // (a house plan: bought once, laid out with B › Plans: houseplans.js)
          const bp = housePlan(e.house), has = game.houseplans.has(e.house), c = planCost(bp);
          row(footprintIcon(bp).toDataURL(), t(`plan.${e.house}`), has ? t('shop.plan.has') : t('shop.house.offer', { price, n: c.n, w: bp.w, h: bp.h }), [[has ? t('shop.plan.learned_btn') : t('shop.buy'), () => {
            pay(price); game.houseplans.learn(e.house);
            note = t('shop.house.learned', { plan: t(`plan.${e.house}`) }); Audio.unlock();
          }, !has && purse() >= price]]);
          continue;
        }
        if (e.animal) {
          const name = has(`nature.name.${e.animal}`) ? t(`nature.name.${e.animal}`) : e.name;
          row(animalIcon(e.animal), name, t('shop.animal.sub', { price, home: ITEMS[ANIMALS[e.animal].home] }), [[t('shop.buy'), () => {
            const why = game.ranch.add(e.animal);
            if (why) { note = why; Audio.error(); return; }
            pay(price); note = t('shop.animal.home', { name }); Audio.unlock();
          }, purse() >= price]]);
          continue;
        }
        if (e.horse) {   // (a horse of a breed: its four bars; its coat and its name are asked once the window is closed)
          const el = row(horseIconUrl(e.horse), t('horse.race.' + e.horse), t('shop.horse.sub', { price, what: t('horse.race.' + e.horse + '.desc') }), [[t('shop.buy'), () => { onClose(); shop = null; game.ranch.buyHorse(e.horse, game.admin ? 0 : price); }, purse() >= price]]);
          el.classList.add('horse');
          el.querySelector('div').insertAdjacentHTML('beforeend', statBars(raceStats(e.horse), 'small'));
          continue;
        }
        if (e.plan) {   // (a plan: it is bought once and teaches how to build that with B)
          const d = BUILDABLE[e.plan], has = game.craft.hasPlan(e.plan), S = d.needs && STATIONS[d.needs];
          const cost = fmt.list(d.cost.map(([m, n]) => t('shop.cost_part', { n, item: ITEMS[m] })));
          const offer = S ? t('shop.plan.offer_station', { price, cost, station: { name: S.name, g: S.fem ? 'f' : 'm' } }) : t('shop.plan.offer', { price, cost });
          row(itemIconUrl(e.plan), t('shop.plan.name', { item: d }), has ? t('shop.plan.has') : offer, [[has ? t('shop.plan.learned_btn') : t('shop.buy'), () => {
            pay(price); game.craft.learnPlan(e.plan);
            note = t('shop.plan.learned', { item: d }); Audio.unlock();
          }, !has && purse() >= price]]);
          continue;
        }
        if (e.refill) {   // (an empty one (refill) filled again (gives): shown only with one in the bag; one or all of them)
          const n = game.inv.count(e.refill);
          if (!n) continue;
          row(itemIconUrl(e.gives), t('shop.refill.name', { item: ITEMS[e.gives] }), t('shop.refill.offer', { price, item: ITEMS[e.refill], n }), [
            [t('shop.refill.btn'), () => refill(e, price, 1), purse() >= price],
            [t('shop.sell_all'), () => refill(e, price, Math.min(n, Math.floor(purse() / price))), n > 1 && purse() >= price * 2],
          ]);
          continue;
        }
        const left = stockLeft(game, shop, e.id), few = Number.isFinite(left) ? ` · ${t(left > 0 ? 'shop.week_left' : 'shop.week_none', { n: left })}` : '';   // (the pharmacy's counter, stocked each Monday: pharmacystock.js)
        const def = ITEMS[e.id], clothes = clothesText(def);   // (a garment also says what it does: "Warmth +3 · Keeps off rain")
        row(itemIconUrl(e.id), def.name, `${fmt.money(price)}${few} · ${clothes ? `${clothes} · ` : ''}${def.desc}`, [   // (what it does first: the line is cut when long)
          // (a garment, not a bag: tried on first, the fitting above)
          ...(CLOTHES_ON && def.wear && !def.bag && !def.hung ? [[t('shop.fit.try'), () => tryOn(e.id, price), true]] : []),
          [t('shop.buy'), () => buy(e.id, price, 1), purse() >= price && left >= 1],
          ['×5', () => buy(e.id, price, 5), left >= 5 && purse() >= price * 5 && def.stack > 1],
        ]);
      }
    } else {
      // (what this shop does not take for its trade: greyed, after the rest, saying so: bizrules.js shopBuys)
      const seen = new Set(), nope = [], why = PEOPLE[shop]?.name ? t('shop.no_buy', { name: PEOPLE[shop].name }) : t('shop.no_buy_here');
      const refuse = (id, name, because = why) => {
        const el = row(itemIconUrl(id), name, because, [[t('shop.sell_one'), () => {}, false]]);
        el.classList.add('no-buy'); el.style.opacity = '.55';
        nope.push(el);
      };
      for (const s of game.inv.slots) {
        if (!s || seen.has(s.id)) continue;
        if (tracked(s.id) && !shopBuys(shop, s.id)) { seen.add(s.id); refuse(s.id, `${ITEMS[s.id].name} ×${game.inv.count(s.id)}`); continue; }
        // (food gone off: no shop pays anything for it, economy.js stackPrice)
        if (spoiled(s)) { seen.add('fish:' + game.inv.slots.indexOf(s)); refuse(s.id, t('shop.stack', { item: ITEMS[s.id].name, n: s.n }), t('shop.rotten')); continue; }
        if (tracked(s.id)) {   // (fish, and what is made of it: each stack has its price, by the kilo and how fresh it is)
          const p = sellPrice(s.id, s), n = s.n, i = game.inv.slots.indexOf(s), of = catchText(s);
          seen.add('fish:' + i);
          const el = row(itemIconUrl(s.id), t('shop.stack', { item: ITEMS[s.id].name, n }), [t('shop.each', { price: unitNow(s.id, p) }), glutNote(s.id), of].filter(Boolean).join(' · '), [[t('shop.sell_one'), () => sellStack(s, 1, p), p > 0], [t('shop.sell_all'), () => sellStack(s, n, p), n > 1 && p > 0]]);
          catchMark(el, s);
          continue;
        }
        seen.add(s.id);
        const p = sellPrice(s.id), n = game.inv.count(s.id), def = ITEMS[s.id];
        if (!p || (def.tool && (def.tier === 1 || TIERS[def.tier]))) continue;   // (the usual tools are not sold)
        if (!shopBuys(shop, s.id)) { refuse(s.id, `${def.name} ×${n}`); continue; }
        row(itemIconUrl(s.id), `${def.name} ×${n}`, [t('shop.each', { price: unitNow(s.id, p) }), glutNote(s.id)].filter(Boolean).join(' · '), [[t('shop.sell_one'), () => sell(s.id, 1, p), true], [t('shop.sell_all'), () => sell(s.id, n, p), n > 1]]);
      }
      $('sh-list').append(...nope);
      if (!seen.size) note = t('shop.nothing_to_sell');
    }
  }
  // (true: bought)
  function buy(id, price, n, extra) {
    if (purse() < price * n || stockLeft(game, shop, id) < n) return false;
    // (no room in the bag: one garment is carried in the hands if they are free, as a piece of furniture; carry.js)
    const hands = game.inv.room(id) < n && n === 1 && !!ITEMS[id]?.wear && !!game.inv.canHand?.(id);
    if (game.inv.room(id) < n && !hands) { note = t(n === 1 && ITEMS[id]?.wear && game.inv.weight ? 'shop.no_room_hands' : 'shop.refill.no_room'); Audio.error(); return false; }
    pay(price * n);
    if (hands) game.inv.toHands(id, extra); else game.inv.add(id, n, extra);
    bought(game, shop, id, n);
    note = t(hands ? 'shop.bought_hands' : 'shop.bought', { n, item: ITEMS[id] });
    Audio.pickup();
    return true;
  }
  // n empty ones (e.refill) given in and as many full ones (e.gives) back
  function refill(e, price, n) {
    n = Math.min(n, game.inv.count(e.refill));
    if (n < 1 || purse() < price * n) return;
    game.inv.remove(e.refill, n);
    const left = game.inv.add(e.gives, n);
    if (left) { game.inv.remove(e.gives, n - left); game.inv.add(e.refill, n); note = t('shop.refill.no_room'); Audio.error(); return; }
    pay(price * n);
    note = t('shop.refill.done', { n, item: ITEMS[e.gives] });
    Audio.pickup();
  }
  const noSale = () => { if (game.admin) { note = t('shop.creative_no_sale'); Audio.error(); } return game.admin; };
  // (of that stack and no other: another day's, or a trophy, is worth something else)
  function sellStack(s, n, p) {
    if (noSale()) return;
    const i = game.inv.slots.indexOf(s);
    if (i < 0 || s.n < n) return;
    if (s.tr) game.gossip?.news('big_catch', shop, s.id);   // (a trophy: whoever buys it tells it)
    const id = s.id;
    game.inv.take(i, n);
    sold(id, n, p);
  }
  function sell(id, n, p) {
    if (noSale()) return;
    game.inv.remove(id, n);
    sold(id, n, p);
  }
  // (p: the usual price of one; each past what the shop takes at it, less: glut.js)
  function sold(id, n, p) {
    const G = glut(), sum = G ? G.total(shop, id, p, n) : p * n;
    G?.add(shop, id, n);
    game.addMoney(sum);
    game.stats?.add('ventas', sum);
    note = t('shop.sold', { n: sum });
    Audio.pickup();
  }
  document.querySelectorAll('[data-shtab]').forEach(b => { b.onclick = () => { tab = b.dataset.shtab; note = ''; fit = null; render(); }; });
  $('sh-close').onclick = () => onClose();
  // (the clothes shop's assistant greets you: clothesshop.js)
  return { render, open(id) { shop = id; tab = 'buy'; fit = null; note = id === 'clothier' ? t('shop.fit.greet') : ''; render(); } };
}
