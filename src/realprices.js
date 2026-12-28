// What everything costs, in euros of the Spain of 2026 (the user's rule: the prices of the market as they are). One line for each thing:
//   id  what a shop asks for one  what one is given for it
// The second is what a farmer selling at the door, a fisherman at the market, a craftsman or somebody with a second-hand thing gets: about
// half of a food's price in the shop, a third of a made thing's, much less for clothes that have been worn. No NPC ever pays as much as
// the thing costs at a stall (economy.js resaleCap).
// The money of the game is in whole cents everywhere (game.money, every price, bill, fine and wage: never a fraction): cents(id), and
// eur(12.5) → 1250 for the ones written in the code. Shown by i18n.js fmt.money and {n, money}.
// Where they come from: the shops' and market prices of 2026 (a chair, an axe, a kilo of anything, a litre of milk); what weighs, by its
// kilos (carry-items.js WEIGHT); gold at some 115 € a gram, copper at some 10 € a kilo.
export const eur = v => Math.round(v * 100);
const T = `
madera .45 .15|tablas 1.5 .5|piedra .3 .05|fibra .1 .03|clay .4 .1|brick .45 .15|carbon .75 .3|cobre 5 2.5|hierro .6 .2|oro 60 45|lingote_cobre 14 8.5|lingote_hierro 3.5 1|lingote_oro 130 105
bellota .2 .05|pina .5 .1|coco 1.5 .6|harina .6 .25|manzana .45 .2|pear .5 .22|cherry .12 .05|bayas 1.5 .6|pulpa .8 .25|huevo .3 .15|huevo_pato .6 .3|huevo_oro 900 450|leche 1.05 .55|leche_cabra 1.9 .9|nata 2.2 1|mantequilla 3 1.5
queso 8 4.5|queso_cabra 10 6|lana 4.5 .5|lana_fina 8 2.5|angora 9 3|fieltro 6 3|miel 6 3.5|plumas .3 .05|trufa 90 45|heno .15 .04|straw .05 .01|manure .2 .02|abono 1.2 .3|cuerda 2.5 .8|tela 5 1.8|cuero 14 5|piel 6 1.5|hueso .5 .1|manteca 1.4 .6
carne_ave 2.4 1.2|carne_conejo 3.8 2|carne_vaca 9.5 4.5|carne_cordero 10 5|carne_cabra 8 4|carne_cerdo 3.8 1.8|carne_venado 9 4|carne_jabali 8 3.5|seal_meat 4 2|seal_roast 8 4|seal_blubber 3 1|asta 35 15|colmillo 18 8|wolf_hide 120 50|wolf_rug 220 100
fillet 4.5 2.2|salted_fish 7 3.5|rotten_fish .3 .05|salt .3 .08|amatista 15 6|esmeralda 250 110|rubi 320 140|diamante 1200 550|fosil_concha 15 6|fosil_hueso 60 25|fosil_ambar 45 20|moneda_antigua 40 18|calavera 40 10|pearl 60 28|seashell 1 .2|seaweed .8 .15|mussel .2 .07
pocion 9 4|pocion_rapidez 18 8|pocion_fuerza 18 8|pocion_resistencia 18 8|pocion_regeneracion 18 8|ice_block 2 .3|glass 12 3|frasco 1.2 .3|cloche 22 8|lamp_oil 4 1.5|oil_lamp 14 5|tinderbox 12 5|vela 2.5 .8|antorcha 5 1.5|baba 1 .2
nabo .65 .3|zanahoria .5 .25|tomate .95 .5|fresa 2.2 1.2|maiz .8 .4|trigo .25 .12|calabaza 6.4 3|potato .35 .17|broad_bean .18 .09|cabbage 1.7 .8|garlic .4 .2|margarita .6 .1|diente_leon .4 .05
semilla_nabo .05 .01|semilla_fresa .6 .15|semilla_zanahoria .05 .01|semilla_tomate .3 .06|semilla_maiz .08 .02|semilla_trigo .03 .01|semilla_calabaza .3 .06|seed_potato .15 .04|seed_broad_bean .1 .03|seed_cabbage .2 .05|seed_garlic .15 .04|semilla_manzano 16 4|pear_sapling 18 4.5|cherry_sapling 19 5
manzana_asada 3 1|mermelada 4 2|coco_tostado 3 1.2|pinones 3.5 1.8|pan_bellota 3 1.2|estofado 9.5 4.5|tortilla 8 3|pan 1.6 .8|tarta_calabaza 18 8|sopa_verduras 6 2.5|pescado_asado 12 4.5|mermelada_fresa 4.5 2.2|palomitas 2 .7|tostada_miel 2.8 1|baked_potato 3 1|potato_omelette 9 4
garlic_soup 6 2.5|bean_stew 8.5 3.5|bread_roll .6 .25|sponge_cake 9 4|pollo_asado 9.5 4.5|conejo_asado 11 5|filete 14 6|cordero_asado 17 8|cabra_asada 14 6|chuleta 10 4.5|venado_asado 16 7|jabali_asado 15 6.5|wedding_cake 320 130
sidra 2.8 1.2|cerveza 2 .8|hidromiel 4 2|apple_juice 2 .8|chamomile .16 .04|mint .16 .04|willow_bark .3 .08|chamomile_tea 1.6 .5|mint_tea 1.6 .5|willow_tea 1.6 .5|poultice 6 2.5
banco 90 35|cantero 120 45|horno 250 90|yunque 380 150|telar 450 180|cocina 650 240|silla 45 16|mesa 110 40|mesa_grande 240 90|cama 190 70|estanteria 75 28|maceta 9 3|lampara 35 14|candelabro 120 50|cofre 95 35|regadera 14 5|aspersor 28 10|gallinero 320 120|establo 2800 900|colmena 85 35|comedero 40 15
barra 380 140|barril 140 55|taburete 28 10|silo 1900 700|cuadra 3200 1100|conejera 110 45|caseta 120 45|cojin 14 5|palomar 380 140|incubadora 140 60|quesera 260 100|alambique 290 120|noria 2600 900|pozo 1400 400|big_well 4200 1400|wheelbarrow 75 28|cart 950 380|stagecoach 14000 5500
barber_chair 420 170|tattoo_chair 480 190|pew 190 75|shop_counter 420 160|display_shelf 160 60|meat_counter 1450 600|gondola 180 60|drinks_fridge 690 260|mirror_station 260 90|exam_couch 220 80|dentist_chair 4200 1800|cash_machine 5500 2200|goods_crate 14 5|desk 230 90|game_table 180 70|dice 4 1|tile_box 25 10|watchtower 28000 9000|watchtower_tall 42000 14000|bell_tower 380000 120000
arco 160 60|flecha 6 1.5|cana 45 18|cana_fibra 140 60|cepillo 9 3|herraduras 45 15|alforjas 110 45|pelota 10 3|lasso 25 9|rattle 6 2|canteen 16 6|water_jug 18 6|worm .15 .03|cut_bait 1 .3|spoon 4 1.5|jig 5.5 2|landing_net 22 8|fish_trap 28 10|rod_rest 12 4|deer_call 28 12|hunting_horn 60 25|red 14 5|mapa_vacio 3 1|mapa 5 1|paper_map 9 3|compass_north 22 8
legend_stag_hide 400 180|legend_stag_head 900 400|legend_stag_mount 1600 750|legend_stag_rug 900 420|legend_boar_hide 300 130|legend_boar_head 700 300|legend_boar_mount 1200 550|legend_boar_rug 700 320
espada 190 70|espada_oro 1500 600|barca 1400 500|caballo 2800 900|mariposa 2 .5|mariquita 2 .5|saltamontes 2 .5|libelula 2 .5|luciernaga 2 .5|escarabajo 2 .5|grillo 2 .5|polilla 2 .5|vitrina 260 95
hacha_hierro 38 14|pico_hierro 34 12|guadana_hierro 48 18|azada_hierro 22 8|pala_hierro 24 8|hammer 16 5|sledgehammer 32 11|hunting_knife 55 20|kitchen_knife 28 10|hunting_rifle 950 420|shotgun 780 330|rifle_cartridge 2.2 .8|shotgun_shell .55 .2|gun_counter 900 320|clothes_counter 480 180|bread_oven 1600 500|bread_shelf 160 60|jar_shelf 180 65|windmill 95000 30000|coach_shelter 4200 1300
camisa 25 7|tunica 35 10|tunica_larga 45 13|chaleco 28 8|delantal 14 4|pantalon 32 9|falda 28 8|botas 85 28|camiseta_interior 8 2|calzoncillos 7 1.5|bragas 6 1.5|calcetines 4 1|sombrero 18 6|gorro 15 5|lazo 3 .8|diadema 5 1.2|flor_pelo 4 1|horquillas 2 .5|corona_flores 18 6|hijab 14 4|mochila 35 11|mochila_grande 110 38|sack 2 .5
wool_coat 140 45|sheepskin_jacket 320 110|linen_shirt 45 14|wool_socks 12 4|lined_boots 110 36|gloves 28 9|leather_apron 55 18|wolf_lined_coat 480 170|rolled_shirt 28 8|wool_jumper 55 18|dress 45 13|jeans 45 13|cargo_trousers 42 12|shorts 22 6|long_skirt 32 9|dungarees 55 16|denim_jacket 60 18|leather_jacket 210 75|raincoat 50 15|long_coat 160 50|trainers 70 20|cap 15 4|scarf 18 6|grain_sack 3 1
costume_ghost 18 5|costume_scarecrow 25 7|costume_witch 30 9|costume_vampire 35 10|costume_pirate 32 9|costume_skeleton 28 8|costume_animal 38 11|costume_pumpkin 25 7|costume_shepherd 28 8|costume_king 45 13|costume_angel 30 9|costume_snowman 38 11|costume_reindeer 28 8|costume_farmer 30 9|costume_grape_picker 30 9
leather_quiver 60 22|belt_pouch 28 10|leather_bag 145 50|soap 2.5 .8|tattoo_kit 120 45|tattoo_ink 9 3|log 7 2.5|map_half_a 5 .5|map_half_b 5 .5|treasure_map 5 .5|carcass_deer 260 95|carcass_hind 210 75|carcass_boar 190 65|bandage 2 .6|disinfectant 3.5 1|suture_kit 14 5|splint 9 3|painkiller 2.5 .8|antibiotic 5.5 1.5|fuel_can 32 9|fuel_can_empty 15 4
sailboat 6500 2600|motorboat 14500 6000|fuel_pump 9800 3500|fuel_station 78000 26000|car_lift 3200 1300|tool_bench 480 180|spare_tyre 105 35|engine_parts 290 100|lamp_unit 180 60|wrench 38 13|carport 3400 1100|phone 329 140
tent 130 45|campfire 25 5|brazier 90 35|signpost 45 15|stone_bench 290 90|stone_trough 260 80|jetty 3800 1200|stone_bridge 24000 7000|timber_bridge 7800 2400|bell_frame 5200 1800|lighthouse 240000 75000|lighthouse_stone 240000 75000|lighthouse_black 240000 75000
net_rack 45 15|fish_rack 40 14|hide_rack 60 22|log_pile 40 14|firewood 5 2|plank_stack 30 11|sawpit 260 90|chop_block 18 5|charcoal_clamp 40 14|charcoal_heap 12 4|hayrick 35 12|hay_pile 6 2|ore_cart 380 140|rail 45 15|spoil_heap 15 2|mine_front 900 250|crypt_hatch 480 140|beached_up 300 90|beached_trestle 300 90|beached_side 300 90|beached_keel 300 90|beached_buried 300 90|beached_hull 1800 500
pennant 18 6|post_lantern 140 50|ivy 12 3|sand_drift 8 1|salt_lick 9 3|oar 32 11|boat_trestles 70 24|compost_bin 48 17|scarecrow 35 12|trough 45 16|hitching_post 60 20|ice_box 260 95|wash_tub 140 50|stairs 900 300|ring 260 90|wedding_arch 220 80|straw_bale 5 2|pumpkin_pile 40 15|corn_sheaf 12 4|harvest_garland 22 8|harvest_cart 320 120|apple_basket 14 5
notice_board 120 45|rural_mailbox 45 16|street_lamp 850 290|market_stall 420 160|plaza_fountain 9500 3000|awning 280 100|parasol 95 35|iron_bench 340 120|litter_bin 160 55|bollard 75 25|traffic_light 2400 800|elevator 38000 12000|stone_column 650 200|altar 1800 600|theatre_seat 190 65|stage_deck 130 45|stage_curtain 620 220|candle_stand 180 70|show_platform 480 170|to_let_sign 6 2
sofa 480 150|cama_doble 320 110|cama_nino 140 50|cuna 160 55|alacena 190 70|mueble_bano 180 60|armario 290 100|chimenea 1200 380|cuadro_valle 45 15|cuadro_mar 45 15|cuadro_flores 45 15|cuadro_noche 45 15|encimera 170 60|fregadero 130 45|banera 290 95|inodoro 140 45|lavabo 85 28|mesa_baja 70 25|sillon 240 80|mesita 50 18|site_pile 12 4|scaffold 220 75|ladder 65 22|comoda 170 60
casco_cobre 180 65|peto_cobre 420 150|grebas_cobre 300 105|botas_cobre 190 65|casco_hierro 230 80|peto_hierro 540 190|grebas_hierro 390 135|botas_hierro 240 85|casco_oro 1150 560|peto_oro 1850 900|grebas_oro 1600 780|botas_oro 950 450
alfombra 35 14|alfombra_persa 90 38|alfombra_rayas 60 25|alfombra_rombos 70 30|alfombra_trenzada 40 16
sack_trigo 10 4.5|sack_harina 22 9|sack_maiz 30 15|sack_heno 6 1.6`;
const TABLE = new Map();
for (const e of T.trim().split(/[|\n]/)) { const [id, buy, sell] = e.trim().split(' '); TABLE.set(id, [eur(+buy), eur(+sell)]); }
// The rugs by the size: a bigger one, a little less a square metre
const RUG = { '1x2': 1.9, '2x2': 3.6, '2x3': 5.2, '3x4': 10 };
for (const id of ['alfombra', 'alfombra_persa', 'alfombra_rayas', 'alfombra_rombos', 'alfombra_trenzada']) for (const [k, f] of Object.entries(RUG)) TABLE.set(`${id}_${k}`, TABLE.get(id).map(v => Math.round(v * f)));
// Fish by the kilo: what the fishmonger asks (economy.js: a typical one of each by its grams); at the market the one who caught it gets KILO_K
export const FISH_KILO = { carpa: 3.5, perca: 12, trucha: 7.5, salmon: 16, lucio: 8, anguila: 22, sardina: 5, lubina: 14, pez_globo: 3, cangrejo: 14, pez_hielo: 8, siluro: 3.5, pulpo: 15, atun: 20, esturion: 18, pez_dorado: 420, tench: 8, barbel: 3, crayfish: 12, mackerel: 5, sea_bream: 13, squid: 14 };
export const KILO_K = 0.55;
// [asked, given] in cents, or undefined
export const real = id => TABLE.get(id);
// The beasts (a shop's entry { animal }) and the horses by their breed: what a farmer asks for one
export const BEASTS = { gallina: eur(14), pato: eur(18), conejo: eur(15), cabra: eur(130), cerdo: eur(170), oveja: eur(140), vaca: eur(1600) };

// A saved game from before the euro (its money, and what else it had in coins, was in whole coins): each coin is one euro. save.eur: done
export const moneyOf = save => { const n = Number.isFinite(save?.money) ? save.money : START; return save?.eur || !Number.isFinite(save?.money) ? n : n * 100; };
export const START = eur(1200);   // what one comes with: some savings, a month of the minimum wage
// What is asked in a town for what is done for one (citytrades.js): a day's menu, a hostel's room, a cleaning at the dentist's, a massage, and a
// scratch card with what it may give ([how likely, cents]: some two thirds of what is paid comes back)
export const FARE = { menu: eur(14), room: eur(45), teeth: eur(60), massage: eur(35), scratch: eur(2) };
export const SCRATCH = [[0.0002, eur(500)], [0.005, eur(20)], [0.04, eur(5)], [0.2, eur(2)]];
