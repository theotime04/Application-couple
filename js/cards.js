/* Jeu de cartes coquin : 100 cartes, 25 par niveau.
   Une ligne par carte :  id | niveau | options | durée en secondes (0 = pas de minuteur) | texte | précision
   Celui ou celle qui tire la carte reçoit : {R} = la personne qui a tiré, {G} = l'autre.
   Accords : {il} {le} {lui} {dlui} {e} pour {R}, {Gil} pour {G}.
   Options : d = défi   f = seulement si {R} est une femme   m = seulement si {R} est un homme
             t = demande un jouet (carte retirée si vous n'en avez pas sous la main) */
window.CARDS_RAW = `
k101|1||60|{G} embrasse {R} dans le cou, lentement.|Une minute de baisers, sans les mains.
k102|1||120|{G} masse les épaules de {R}.|{R} ferme les yeux et se laisse faire.
k103|1||0|{G} murmure à l'oreille de {R} trois choses qui lui plaisent chez {lui}.|À voix basse, tout près.
k104|1||90|{G} caresse les cheveux de {R}.|La tête de {R} posée sur ses genoux.
k105|1||0|{G} dépose dix baisers sur le visage de {R}, sans toucher sa bouche.|Front, paupières, joues, coin des lèvres.
k106|1||60|{G} embrasse {R} comme au premier jour.|Un seul baiser, qui dure.
k107|1||120|{G} masse les mains de {R}, doigt après doigt.|Paumes, poignets, puis chaque doigt.
k108|1|d|60|Défi : {R} et {G} se regardent dans les yeux, sans parler ni rire.|Le premier qui rit doit un baiser à l'autre.
k109|1||60|{G} prend {R} dans ses bras et ne {le} lâche plus.|Un vrai câlin, debout, sans un mot.
k110|1||45|{G} embrasse l'intérieur des poignets de {R}.|Là où la peau est la plus fine.
k111|1||120|{G} masse les pieds de {R}.|Sans chatouiller, ou presque.
k112|1||90|{G} caresse le dos de {R} du bout des doigts, sous ses vêtements.|Très légèrement, jusqu'aux frissons.
k113|1||0|{G} raconte à {R} le jour où {Gil} l'a trouvé{e} le plus désirable.|Un souvenir précis, avec les détails.
k114|1||120|{G} invite {R} à danser un slow, collés-serrés.|Mettez une chanson, ou fredonnez-la.
k115|1||60|{G} enlace {R} par derrière et l'embrasse sur la nuque.|Les mains posées sur son ventre.
k116|1|d|45|Défi : {G} approche sa bouche de celle de {R}, sans jamais la toucher.|Le premier qui craque embrasse l'autre.
k117|1||0|{G} retire un vêtement à {R}, lentement.|Un seul, avec un baiser sur la peau découverte.
k118|1||90|{G} masse le cuir chevelu de {R}.|Du front à la nuque, les yeux fermés.
k119|1||30|{G} mordille doucement le lobe de l'oreille de {R}.|Avec un souffle chaud pour finir.
k120|1||0|{G} écrit un mot du bout du doigt dans le dos de {R}, qui doit deviner.|Trois essais ; un baiser par erreur.
k121|1||60|{G} embrasse {R} le long de la colonne vertébrale.|De la nuque au creux des reins.
k122|1||60|{R} s'assoit sur les genoux de {G}, qui l'embrasse.|Face à face, enlacés.
k123|1||30|{G} souffle doucement dans le cou de {R}, puis y dépose un baiser.|Juste sous l'oreille.
k124|1|d|60|Défi : {G} doit faire frissonner {R} en ne touchant que ses bras.|Du bout des doigts ou du bout des lèvres.
k125|1||0|{G} dit à {R} ce dont {Gil} a envie ce soir.|Sans rien faire encore : seulement les mots.
k201|2||90|{G} retire le haut de {R}, en embrassant chaque centimètre découvert.|Sans se presser.
k202|2||180|{G} masse le dos nu de {R} avec de l'huile.|À défaut d'huile, une crème fera l'affaire.
k203|2||90|{G} bande les yeux de {R} et l'embrasse où {Gil} veut.|Un foulard suffit.
k204|2||60|{G} promène un glaçon sur le cou et le ventre de {R}.|Puis réchauffe la peau avec sa bouche.
k205|2||90|{G} embrasse et caresse la poitrine de {R}.|Seins ou torse, tétons compris.
k206|2||90|{G} embrasse l'intérieur des cuisses de {R}, en remontant, sans aller jusqu'au bout.|S'arrêter juste avant, c'est tout l'intérêt.
k207|2|d|90|Défi : {R} reste parfaitement immobile pendant que {G} {le} caresse partout.|Chaque mouvement coûte un vêtement.
k208|2||0|{G} se déshabille pour {R}, lentement.|Un strip-tease, jusqu'aux sous-vêtements.
k209|2||90|{G} caresse {R} par-dessus ses sous-vêtements.|Sans jamais passer dessous.
k210|2||120|{G} masse les fesses de {R}.|À pleines mains, avec de l'huile si possible.
k211|2||90|{R} guide la main de {G} là où {il} a envie d'être touché{e}.|Sans un mot.
k212|2||60|{G} embrasse le ventre de {R} en descendant lentement, et s'arrête à la limite.|Jusqu'à la lisière des sous-vêtements.
k213|2||90|{G} bande les yeux de {R} et {le} caresse avec un objet doux, que {R} doit deviner.|Plume, pinceau, foulard de soie.
k214|2||120|{G} embrasse {R} partout, sauf là où {il} en a le plus envie.|Tout le corps, en évitant l'essentiel.
k215|2||0|{G} retire les derniers vêtements de {R}.|Lentement, sans {le} quitter des yeux.
k216|2|d|120|Défi : {G} et {R} s'embrassent sans se toucher avec les mains.|Mains dans le dos pour tous les deux.
k217|2||45|{G} glisse une main dans les cheveux de {R} et les tire doucement pendant un baiser.|Ferme, mais doux.
k218|2||90|{G} fait glisser ses ongles, très légèrement, des épaules de {R} jusqu'à ses cuisses.|{R} est allongé{e} sur le ventre.
k219|2||60|{G} dit à {R}, les yeux dans les yeux, « j'ai envie de toi », puis lui montre comment.|Une minute, pas plus.
k220|2||90|{G} s'allonge sur {R}, peau contre peau, sans bouger.|Nus, ou presque : on respire ensemble.
k221|2||60|{G} embrasse le cou de {R} avec la langue, de l'épaule jusqu'à l'oreille.|Lentement, d'un seul trait.
k222|2||120|{G} verse un filet d'huile tiède sur le ventre de {R} et l'étale lentement.|Réchauffée entre les mains d'abord.
k223|2|d|90|Défi : {R} doit garder le silence pendant que {G} cherche à {le} faire gémir.|Un son, et {R} retire un vêtement.
k224|2||120|{G} caresse {R} entre les jambes, avec la main, très lentement.|Caresses intimes ; on s'arrête au signal, même si c'est difficile.
k225|2||90|{R} choisit une partie de son corps, et {G} s'y consacre avec la bouche.|Partout, sauf entre les jambes : ce sera pour plus tard.
k301|3||180|{G} donne du plaisir à {R} avec sa bouche.|Sexe oral, trois minutes au compteur.
k302|3||120|{R} reste debout contre un mur ; {G} s'agenouille et s'occupe {dlui} avec sa bouche.|Sexe oral, debout.
k303|3||180|Tête-bêche, {G} et {R} se donnent du plaisir avec la bouche en même temps.|Le 69.
k304|3||150|{G} caresse {R} avec la main jusqu'au bord du plaisir, puis s'arrête.|Masturbation ; interdiction d'aller au bout.
k305|3|d|180|Défi : {R} doit tenir trois minutes sans jouir, pendant que {G} fait tout pour.|Tous les moyens sont permis.
k306|3||120|{G} bande les yeux de {R} et pose sa bouche là où {R} ne s'y attend pas.|Sexe oral à l'aveugle.
k307|3||90|{G} garde un glaçon en bouche pour embrasser {R} entre les jambes.|Chaud et froid pendant le sexe oral.
k308|3|f|150|{G} lèche {R} très lentement, du bout de la langue seulement.|Cunnilingus tout en douceur.
k309|3|m|150|{G} prend {R} en bouche très lentement, sans le quitter des yeux.|Fellation, les yeux dans les yeux.
k310|3||120|{R} se caresse devant {G}, qui regarde sans toucher.|Se donner du plaisir sous le regard de l'autre.
k311|3||150|{G} attache les poignets de {R} avec un foulard et {le} caresse à sa guise.|Un nœud qui se défait vite ; « pause » arrête tout.
k312|3|t|180|{G} utilise un jouet vibrant sur {R}.|Vibromasseur, en suivant ses réactions.
k313|3||120|{R} s'allonge sur le ventre ; {G} {le} caresse entre les jambes, par derrière.|Caresses intimes ; {R} ne voit rien venir.
k314|3||60|{G} embrasse et mordille les fesses de {R}.|Sans laisser de marque, ou presque.
k315|3|d|240|Défi : {G} amène {R} trois fois au bord du plaisir, sans {le} laisser finir.|{R} prévient chaque fois qu'{il} est tout près.
k316|3||240|{G} masse {R} à l'huile, entièrement nu{e}, en finissant par les zones les plus intimes.|Un massage complet qui dérive.
k317|3||180|{G} et {R} font l'amour au ralenti.|Pénétration très lente, trois minutes, puis on s'arrête.
k318|3||180|{R} choisit la position, {G} s'exécute.|Trois minutes, puis carte suivante.
k319|3||90|{G} dit à {R} des mots crus à l'oreille tout en {le} caressant.|Les mots qui {le} font réagir.
k320|3||120|Devant un miroir, {G} caresse {R}, qui doit regarder.|Caresses intimes, face à la glace.
k321|3||0|{G} donne cinq petites tapes sur les fesses de {R}, puis embrasse là où ça chauffe.|Une fessée légère.
k322|3||180|{R} est allongé{e} sur le dos ; {G} s'installe sur {lui} et mène le rythme.|{R} n'a pas le droit de bouger.
k323|3||0|{G} s'occupe de {R} avec sa bouche jusqu'au bout, si {R} en a envie.|Sexe oral jusqu'à l'orgasme, sans minuteur.
k324|3|f|150|{G} caresse {R} avec les doigts, dedans et dehors à la fois.|Caresses internes et clitoris en même temps.
k325|3|m|150|{G} caresse {R} à l'huile, lentement, sur toute la longueur.|Masturbation à l'huile.
k401|4||180|{R} s'installe à califourchon au-dessus du visage de {G}.|Facesitting : {R} guide ; {G} doit pouvoir respirer et faire signe à tout moment.
k402|4||120|{G} explore du bout du doigt, avec douceur, la zone la plus secrète de {R}.|Caresses anales externes, avec de l'huile, sans jamais forcer.
k403|4||120|La bouche de {G} descend plus bas que d'habitude sur {R}.|Anulingus ; une douche avant met tout le monde à l'aise.
k404|4|m t|0|{G} inverse les rôles et vient en {R} avec un jouet porté à la taille.|Pegging : gode-ceinture, lubrifiant, et {R} donne le rythme.
k405|4|t|180|{G} utilise sur {R} un petit jouet prévu pour cette zone secrète.|Plug anal : petite taille, base évasée, beaucoup de lubrifiant.
k406|4||150|{G} glisse un doigt en {R}, très lentement, pendant que sa bouche s'occupe du reste.|Pénétration anale au doigt et sexe oral en même temps.
k407|4||240|Yeux bandés et poignets liés, {R} ne contrôle plus rien : {G} fait ce qu'{Gil} veut.|Deux foulards ; « pause » arrête tout.
k408|4||180|{G} donne trois ordres à {R}, qui obéit sans discuter.|Jeu de domination, dans vos limites.
k409|4|m|120|{G} prend {R} en bouche aussi profondément qu'{Gil} le peut.|Gorge profonde, au rythme de {G}.
k410|4||0|{R} va jusqu'au bout sur le corps de {G}, là où {G} le décide.|Jouir sur le ventre, la poitrine ou les fesses.
k411|4|d f|0|Défi : {R} doit jouir deux fois ; {G} ne s'arrête pas après la première.|Orgasmes enchaînés ; « pause » si c'est trop.
k412|4||0|{G} attache {R} au lit et s'occupe {dlui} avec sa bouche jusqu'au bout.|Poignets liés, sexe oral jusqu'à l'orgasme.
k413|4|t|180|{G} utilise un jouet en {R} pendant que sa bouche s'occupe {dlui}.|Jouet intime et sexe oral à la fois.
k414|4|d|300|Défi : {G} amène {R} cinq fois au bord du plaisir avant de {le} laisser finir.|Frustration choisie : {R} prévient chaque fois.
k415|4|f|150|{R} se met à quatre pattes ; {G} la lèche par derrière.|Cunnilingus par derrière.
k416|4||180|{R} demande à voix haute exactement ce qu'{il} veut ; {G} le fait, sans discuter.|Un souhait précis, sans détour.
k417|4|f|180|{R} se penche en avant ; {G} lui fait l'amour par derrière.|Levrette, debout ou sur le lit.
k418|4||0|{G} donne à {R} une vraie fessée, puis du plaisir.|Dix tapes appuyées, puis sa bouche ou sa main.
k419|4||150|{G} raconte à {R}, tout en {le} caressant, un fantasme avec une autre personne.|Seulement des mots : un homme ou une femme en plus, en imagination.
k420|4||180|Devant le miroir, {G} et {R} font l'amour, et {R} doit regarder.|Sans détourner les yeux.
k421|4||180|{R} se caresse ; {G} lui dit quoi faire, et quand s'arrêter.|Se donner du plaisir sur ordre.
k422|4||120|{G} s'occupe de {R} avec sa bouche pendant qu'un glaçon fond sur son ventre.|Sexe oral et froid à la fois.
k423|4||180|Pendant l'amour, {G} caresse aussi la zone secrète de {R}.|Stimulation anale pendant la pénétration.
k424|4|m|0|{R} va jusqu'au bout dans la bouche de {G}, si {G} en a envie.|Avaler ou non reste le choix de {G}.
k425|4||300|Carte blanche : {G} a cinq minutes pour faire de {R} ce qu'{Gil} veut.|Dans vos limites habituelles ; « pause » arrête tout.
`;
window.CARDS = window.CARDS_RAW.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
  const f = l.split('|'); const o = f[2] ? f[2].split(/\s+/) : [];
  return { id: f[0], level: Number(f[1]), dare: o.includes('d'), sex: o.includes('f') ? 'f' : (o.includes('m') ? 'm' : null), toy: o.includes('t'), d: Number(f[3]) || 0, text: f[4], detail: f[5] || '' };
});
/* Gage tiré au hasard quand on refuse une carte. */
window.PENALTIES = [
  "{R} retire un vêtement.",
  "{R} embrasse {G} là où {Gil} le décide.",
  "{R} masse les épaules de {G} pendant trente secondes.",
  "{R} dit à {G} une chose qu'{il} n'a jamais osé lui dire.",
  "{G} choisit la prochaine carte de {R}, au niveau de son choix.",
  "{R} embrasse {G} pendant trente secondes, sans les mains.",
  "{G} chuchote un ordre à {R}, qui l'exécute.",
  "{R} retire un vêtement à {G}, avec les dents si possible."
];
