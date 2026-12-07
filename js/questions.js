/* Questions d'« Entre nous », nouveau format.
   Une ligne par question :  id | thème | options | question | détail
   Pour un choix :           id | thème | c ...   | question | option A | option B | détail (facultatif)

   Options (séparées par des espaces) :
     s   scénario            c   choix entre deux options (l'id commence par c_)
     m   miroir de la ligne précédente (donner / recevoir) : le match se fait en croisé
     !   sujet sensible
   Ciblage selon la situation du couple (configurateur) :
     hE  seulement si vous vivez ensemble      hX  seulement si vous ne vivez pas ensemble
     hD  seulement à distance                  a1  début de relation      a3  longue durée
     k0  seulement sans enfant à la maison     k+  seulement avec enfant(s)
     ks  pas avec des enfants de moins de 6 ans
     kb  avec un enfant de 0 à 2 ans   kp  3 à 5 ans   ke  6 à 11 ans   ka  12 à 17 ans

   Les identifiants ne doivent jamais changer : les réponses y sont rattachées.
   Après un ajout ou un retrait de miroir, mettre à jour la table question_pairs (supabase/schema.sql). */
window.CATS = {
  so: { label: 'Sorties & voyages', kind: 'q', level: 0 },
  ma: { label: 'Vie à la maison', kind: 'q', level: 0 },
  co: { label: 'Tendresse & attentions', kind: 'q', level: 0 },
  en: { label: 'Parents & enfants', kind: 'q', level: 0 },
  i1: { label: 'Doux & romantique', kind: 'i', level: 1 },
  i2: { label: 'Sensuel', kind: 'i', level: 2 },
  i3: { label: 'Épicé', kind: 'i', level: 3 },
  i4: { label: 'Très osé', kind: 'i', level: 4 }
};

window.QRAW = `
so01|so|ks|Aimerais-tu qu'on parte un week-end sans rien réserver, en décidant de la direction le matin même ?|Un sac léger, la voiture ou une gare, et on choisit sur place où dormir.
so02|so|kb kp|Aimerais-tu qu'on confie le petit une nuit pour partir tous les deux, même pas loin ?|Une seule nuit, à moins d'une heure de route, avec quelqu'un de confiance à la maison.
so03|so||Est-ce que ça te plairait qu'on ait un soir par mois réservé à une vraie sortie en amoureux ?|Une date fixe dans l'agenda, organisée à tour de rôle, téléphones rangés.
so04|so|s ks|Samedi, 7 heures. Je te réveille avec un café, la voiture est prête et tu ne sais pas où l'on va. Tu me suis ?|Une journée surprise préparée par l'un pour l'autre : destination, repas et activité gardés secrets.
c_so05|so|c|Pour nos prochaines vacances, plutôt…|Une semaine à ne rien faire au bord de l'eau|Un voyage itinérant où l'on change d'endroit tous les deux jours
so06|so||Aimerais-tu qu'on refasse notre tout premier rendez-vous, au même endroit ?|Même lieu, même heure, et on se raconte ce qu'on a pensé l'un de l'autre ce jour-là.
so07|so||Est-ce que tu aimerais qu'on se lance ensemble dans une activité nouvelle pour nous deux ?|Danse, escalade, poterie, cuisine : un cours d'essai suffit pour voir si ça nous plaît.
c_so08|so|c|Un samedi soir idéal, plutôt…|Un restaurant, puis un verre en ville|Un plateau-repas, un film et un plaid
so09|so||Aimerais-tu qu'on aille voir un concert ou un spectacle que l'un choisit pour l'autre ?|Chacun son tour choisit ; l'autre ne découvre le programme que le jour même.
so10|so||Est-ce que tu rêves qu'on fasse un jour un grand voyage, loin et longtemps ?|Trois semaines ou plus, sur un autre continent. On commence par choisir la destination ensemble.
so11|so||Aimerais-tu qu'on dorme une nuit dans un endroit insolite ?|Cabane dans les arbres, yourte, péniche ou bulle sous les étoiles.
so12|so||Est-ce que ça te plairait qu'on passe une journée entière dehors, sans téléphone ?|Une randonnée, un pique-nique au sommet, et personne pour nous joindre jusqu'au soir.
so13|so|s ks|Un mardi soir, je passe te chercher à la sortie du travail sans prévenir et je t'emmène dîner. Tu aimerais ?|Une sortie improvisée en pleine semaine, pour casser la routine.
so14|so||Aimerais-tu qu'on s'offre une journée de détente dans un spa ou des thermes ?|Bains chauds, hammam, peignoirs : une journée entière à ne rien faire, côte à côte.
so15|so||Est-ce que tu aimerais qu'on parte quelques jours avec un couple d'amis ?|Une maison louée à plusieurs, des repas partagés, et nos moments rien qu'à deux quand même.
c_so16|so|c|Pour un voyage à deux, plutôt…|Une grande ville à arpenter|La nature et les grands espaces
so17|so||Aimerais-tu qu'on se lève un matin très tôt pour aller voir le soleil se lever quelque part ?|Un thermos, une couverture, un point de vue, et on rentre se recoucher ensuite.
so18|so||Est-ce que ça t'amuserait qu'on joue les touristes dans notre propre ville, le temps d'une journée ?|Un quartier qu'on ne connaît pas, un musée jamais visité, un restaurant choisi au hasard.
so19|so||Aimerais-tu qu'on parte sur les routes en van, sans itinéraire précis ?|Quelques jours ou deux semaines : on dort là où le paysage nous plaît.
so20|so||Est-ce que tu aimerais qu'on fête chaque anniversaire de notre couple dans un lieu différent ?|Une ville, un restaurant ou un paysage nouveau chaque année, pour se fabriquer des souvenirs.
so21|so|k+|Aimerais-tu qu'on organise une vraie sortie en famille par mois, choisie ensemble ?|Zoo, forêt, musée ou plage : une demi-journée où l'on est tous vraiment disponibles.
so22|so|k+|Est-ce que tu aimerais qu'on parte quelques jours sans les enfants, une fois par an ?|Rien que tous les deux, pendant que les enfants sont gardés par la famille.
so23|so|hD|Aimerais-tu qu'on se retrouve à mi-chemin, dans une ville que ni l'un ni l'autre ne connaît ?|Chacun fait la moitié de la route, et on découvre l'endroit ensemble le temps d'un week-end.
so24|so||Est-ce que ça te plairait qu'on sorte danser tous les deux ?|Un bal, une soirée salsa ou une piste de danse, jusqu'à ce que nos pieds demandent grâce.
so25|so||Aimerais-tu qu'on prenne l'habitude d'un brunch en terrasse le dimanche ?|Un endroit à nous, où l'on finit par connaître le serveur.
so26|so||Est-ce que tu aimerais qu'on aille à un festival ou à un concert en plein air cet été ?|Une journée de musique, une couverture dans l'herbe, et on rentre tard.
c_so27|so|c|En voyage, plutôt…|Partir à l'aventure, sans plan|Tout prévoir à l'avance pour ne rien manquer
so28|so||Aimerais-tu qu'on aille voir la mer hors saison, juste pour marcher sur la plage ?|Un jour d'hiver, des écharpes, du vent, et un chocolat chaud au retour.

ma01|ma|hE|Aimerais-tu qu'on garde une soirée par semaine sans écrans, juste nous deux ?|Téléphones dans une autre pièce ; de la musique, un jeu, une discussion, ou rien du tout.
ma02|ma|hE|Est-ce que ça te ferait du bien qu'on se couche plus souvent à la même heure ?|Se retrouver au lit ensemble, même dix minutes, avant de dormir.
ma03|ma|hE !|Aimerais-tu qu'on revoie ensemble qui fait quoi à la maison ?|On liste les tâches, chacun dit celles qu'il déteste, et on essaie une autre répartition pendant un mois.
ma04|ma|s hE ks|Dimanche matin, rien de prévu. Je t'apporte le petit-déjeuner au lit et on y reste jusqu'à midi. Ça te tente ?|Une grasse matinée assumée : un plateau, du café, et rien d'autre au programme.
ma05|ma|s hE kb kp|Dimanche matin. Je me lève avec le petit, je te laisse dormir, et je reviens avec un café quand tu ouvres les yeux. Tu aimerais ?|Recevoir une grasse matinée, un dimanche sur deux.
ma06|ma|m hE kb kp|Aimerais-tu m'offrir une grasse matinée un dimanche sur deux, en te levant avec le petit ?|Offrir une grasse matinée à l'autre, à tour de rôle.
ma07|ma|hE|Est-ce que tu aimerais qu'on cuisine ensemble un vrai repas une fois par semaine ?|On choisit la recette à deux, l'un coupe, l'autre cuit, un verre à la main.
c_ma08|ma|c hE|Le matin, plutôt…|Dix minutes de café ensemble avant de partir|Se laisser dormir, et se retrouver vraiment le soir
ma09|ma||Aimerais-tu que l'on ait chacun une soirée à soi dans la semaine, sans avoir à se justifier ?|Sport, amis, lecture ou solitude : un temps personnel prévu d'avance, pour mieux se retrouver.
ma10|ma|hE|Aimerais-tu qu'on refasse notre chambre pour en faire un vrai cocon ?|Une lumière douce, du beau linge de lit, plus d'écran : un endroit rien que pour nous.
ma11|ma|hE|Est-ce que ça te plairait qu'on ait une série qu'on ne regarde qu'ensemble ?|Interdiction d'avancer sans l'autre : un rendez-vous à nous, deux soirs par semaine.
ma12|ma|hE|Aimerais-tu qu'on prenne l'apéritif tous les deux le vendredi soir pour lancer le week-end ?|Un verre, quelque chose à grignoter, et on se raconte notre semaine.
ma13|ma|hE !|Est-ce que tu aimerais qu'on fasse le point sur nos dépenses une fois par mois, sans stress ?|Vingt minutes, un café, les comptes sous les yeux, et un petit projet à financer ensemble.
ma14|ma|hE|Aimerais-tu qu'on range nos téléphones pendant les repas ?|Une corbeille dans l'entrée : on les y pose avant de passer à table.
ma15|ma|s hE|Je mets notre chanson dans le salon et je te tends la main, là, au milieu de la vaisselle. Tu danses ?|Danser chez nous, sans raison, trois minutes volées à la soirée.
ma16|ma|hE|Est-ce que ça te ferait du bien qu'on fasse un grand tri de nos affaires ensemble ?|Une pièce par week-end : on garde, on donne, on jette, et on respire mieux.
ma17|ma|hX|Aimerais-tu qu'on passe plus de nuits l'un chez l'autre en semaine ?|Une ou deux nuits fixes, avec une brosse à dents et quelques affaires chez chacun.
ma18|ma|hX !|Est-ce que l'idée de vivre ensemble te fait envie ?|En parler sans pression : quand, où, et ce que chacun veut garder de son espace.
ma19|ma|hD|Aimerais-tu qu'on ait un rendez-vous vidéo fixe, comme un vrai dîner à distance ?|Même heure chaque semaine, chacun avec son assiette, comme si on était à la même table.
ma20|ma|hD|Est-ce que tu aimerais qu'on s'endorme parfois ensemble au téléphone ?|On laisse l'appel ouvert et on s'endort en entendant la respiration de l'autre.
ma21|ma|hE|Aimerais-tu qu'on reçoive des amis à dîner plus souvent ?|Une tablée par mois, sans se mettre la pression sur le menu.
ma22|ma|hE !|Aimerais-tu qu'on décide ensemble de la place de nos familles dans nos week-ends ?|Combien de visites par mois, et quels week-ends on garde rien que pour nous.
ma23|ma|hE|Est-ce que ça te plairait qu'on fasse pousser quelque chose ensemble ?|Des aromatiques sur le rebord de la fenêtre ou un petit potager : on arrose à tour de rôle.
c_ma24|ma|c hE|Notre maison, plutôt…|Ouverte, avec souvent du monde|Un refuge rien qu'à nous
ma25|ma|hE k+|Aimerais-tu qu'on garde une heure rien qu'à nous après le coucher des enfants ?|Ni rangement ni téléphone pendant une heure : un thé, le canapé, nous deux.
ma26|ma|hE|Aimerais-tu que je te prépare ton plat préféré par surprise, un soir de semaine ?|Recevoir un dîner surprise, sans occasion particulière.
ma27|ma|m hE|Aimerais-tu me préparer mon plat préféré par surprise, un soir de semaine ?|Offrir un dîner surprise, sans occasion particulière.

co01|co||Est-ce que tu aimerais que je te prenne plus souvent dans mes bras, sans raison ?|Recevoir un vrai câlin de vingt secondes, debout dans la cuisine ou en rentrant le soir.
co02|co|m|Aimerais-tu me prendre plus souvent dans tes bras, sans raison ?|Offrir un vrai câlin de vingt secondes, sans attendre que l'autre le demande.
co03|co||Aimerais-tu qu'on se dise chaque soir une chose qu'on a aimée chez l'autre dans la journée ?|Une seule phrase, au moment de se coucher.
co04|co||Est-ce que ça te toucherait que je t'écrive une vraie lettre de temps en temps ?|Recevoir une lettre écrite à la main, glissée dans ton sac ou sous l'oreiller.
co05|co|m|Aimerais-tu m'écrire une vraie lettre de temps en temps ?|Écrire à la main ce qu'on ne dit pas à voix haute, et le glisser là où l'autre le trouvera.
co06|co|s|Tu rentres d'une journée difficile. Je ne pose pas de questions : je te fais couler un bain, je prépare à manger et je m'occupe de tout ce soir. Tu aimerais ?|Être pris(e) en charge une soirée entière, sans avoir à le demander.
co07|co|m|Aimerais-tu t'occuper de tout pour moi, un soir où je rentre épuisé(e) ?|Prendre l'autre en charge une soirée entière : bain, repas, et aucune question.
co08|co|!|Aimerais-tu qu'on parle plus facilement de ce qui nous contrarie, avant que ça s'accumule ?|Un moment calme chaque semaine : chacun dit une chose qui l'a gêné et une chose qu'il a appréciée.
c_co09|co|c|Pour te sentir aimé(e), plutôt…|Des mots : compliments, messages, « je t'aime »|Des gestes : câlins, attentions, coups de main
co10|co||Aimerais-tu recevoir de moi un petit message tendre dans la journée, sans raison ?|Trois mots suffisent : « je pense à toi ».
co11|co|m|Aimerais-tu m'envoyer un petit message tendre dans la journée, sans raison ?|Trois mots suffisent : « je pense à toi ».
co12|co||Aimerais-tu que je te dise plus souvent ce que je trouve beau chez toi ?|Recevoir des compliments précis : un regard, une tenue, une façon de rire.
co13|co|m|Aimerais-tu me dire plus souvent ce que tu trouves beau chez moi ?|Dire à voix haute ce qu'on pense tout bas en regardant l'autre.
co14|co||Est-ce que tu aimerais qu'on se tienne plus souvent la main quand on marche ?|Dans la rue, au marché, en voiture : un petit geste qui dit « on est ensemble ».
co15|co||Aimerais-tu qu'on prenne un moment chaque mois pour parler de nous ?|Ce qui va bien, ce qui manque, et ce qu'on a envie de vivre le mois prochain.
co16|co||Aimerais-tu que je te fasse de petites surprises, sans occasion ?|Recevoir une fleur, une pâtisserie, un mot : presque rien, mais pensé pour toi.
co17|co|m|Aimerais-tu me faire de petites surprises, sans occasion ?|Offrir une fleur, une pâtisserie, un mot : presque rien, mais pensé pour l'autre.
co18|co||Est-ce que tu aimerais qu'on se retrouve chaque soir par un vrai câlin, avant toute chose ?|Avant le courrier, le dîner ou les nouvelles du jour : dix secondes dans les bras l'un de l'autre.
co19|co|!|Aimerais-tu qu'on puisse se dire ce qui nous rend jaloux, sans se juger ?|Nommer la situation, ce qu'on a ressenti, et ce qui nous rassurerait.
co20|co|s|On éteint tout, on s'allonge dans le noir, et on se raconte un souvenir d'enfance que l'autre ne connaît pas. Ça te dit ?|Une soirée à se raconter, pour continuer à se découvrir.
co21|co||Aimerais-tu que je t'écoute parfois sans chercher de solution ?|Être simplement écouté(e) : pas de conseil, juste « je comprends ».
co22|co|m|Aimerais-tu m'écouter parfois sans chercher de solution ?|Écouter simplement : pas de conseil, juste « je comprends ».
co23|co||Est-ce que tu aimerais qu'on se dise « je t'aime » plus souvent, à voix haute ?|Au réveil, au téléphone, au milieu d'une phrase : sans attendre le bon moment.
c_co24|co|c|Après une dispute, plutôt…|En reparler tout de suite, tant que c'est chaud|Laisser retomber, et en reparler le lendemain
co25|co||Aimerais-tu qu'on se prenne plus souvent en photo tous les deux ?|Une photo par sortie, et un album que l'on imprime chaque année.
co26|co|a3|Aimerais-tu qu'on se redise ce qui nous a fait tomber amoureux l'un de l'autre ?|Chacun raconte le moment précis où il a su, et ce qui continue de lui plaire aujourd'hui.
co27|co|a1|Est-ce que tu aimerais qu'on se raconte ce qu'on a ressenti lors de nos toutes premières semaines ?|Les doutes, les papillons, le premier message : la version de chacun.
co28|co|hE|Aimerais-tu qu'on s'endorme plus souvent dans les bras l'un de l'autre ?|En cuillère ou la tête sur l'épaule, au moins le temps de s'endormir.
co29|co||Aimerais-tu que je te masse les pieds devant un film, après une longue journée ?|Recevoir un massage des pieds, sans rien avoir à faire en échange.
co30|co|m|Aimerais-tu me masser les pieds devant un film, après une longue journée ?|Offrir un massage des pieds, simplement pour faire du bien.
co31|co|!|Aimerais-tu qu'on parle de nos envies d'avenir, même si on ne voit pas tout pareil ?|Travail, lieu de vie, rythme : chacun décrit sa vie idéale dans cinq ans, puis on compare.

en01|en|k+|Aimerais-tu qu'on ait un soir par mois sans enfants, avec une vraie garde ?|Une date fixe, une baby-sitter réservée d'avance, et on sort ou on profite de la maison.
en02|en|k+ !|Est-ce que tu aimerais qu'on répartisse autrement ce qui concerne les enfants ?|Rendez-vous médicaux, école, bains, nuits : on liste tout et on rééquilibre.
en03|en|kb|Aimerais-tu qu'on se relaie la nuit pour que chacun retrouve de vraies nuits complètes ?|Une nuit sur deux : celui qui dort met des bouchons, l'autre gère les réveils.
en04|en|kb|Est-ce que ça te ferait du bien d'avoir deux heures rien qu'à toi chaque week-end, pendant que je garde le petit ?|Recevoir deux heures de liberté : sport, sieste, amis ou silence.
en05|en|m kb|Aimerais-tu m'offrir deux heures rien qu'à moi chaque week-end, pendant que tu gardes le petit ?|Offrir deux heures de liberté à l'autre, sans qu'il ait à demander.
en06|en|kb|Aimerais-tu qu'on profite de la sieste du petit pour nous retrouver, plutôt que de ranger ?|Canapé, café, câlin ou sieste à deux : le linge attendra.
en07|en|kb kp|Aimerais-tu qu'on fasse garder le petit un dimanche matin pour rester au lit tous les deux ?|Les grands-parents ou une garde de 8 heures à midi : une matinée comme avant.
en08|en|kb kp|Est-ce que tu aimerais qu'on fasse le rituel du coucher à tour de rôle ?|Un soir chacun : bain, histoire, câlin, pendant que l'autre souffle.
en09|en|kp ke|Aimerais-tu qu'on passe chacun un moment seul avec chaque enfant, une fois par semaine ?|Une heure rien qu'avec lui : une balade, un jeu, un goûter.
en10|en|kp ke|Est-ce que tu aimerais qu'on invente une tradition de famille pour le dimanche ?|Crêpes, balade ou jeu de société : toujours la même, pour qu'ils s'en souviennent plus tard.
en11|en|ke ka|Aimerais-tu qu'on parte parfois en week-end avec un seul enfant à la fois ?|Un parent et un enfant, ou nous deux avec lui : un tête-à-tête qui compte.
en12|en|ke !|Est-ce que tu aimerais qu'on fixe ensemble les règles des écrans à la maison ?|Durées, horaires, lieux : une règle commune, que l'on applique aussi à nous.
en13|en|ka !|Aimerais-tu qu'on se mette d'accord sur les libertés qu'on laisse à notre ado ?|Sorties, horaires, téléphone : une ligne commune avant de lui en parler.
en14|en|ka|Est-ce que ça te plairait qu'on profite des soirées où l'ado sort pour sortir nous aussi ?|Il a sa soirée, nous avons la nôtre.
en15|en|k+|Aimerais-tu qu'on se parle chaque soir cinq minutes d'autre chose que des enfants ?|Ni logistique ni école : une idée, une envie, quelque chose qui nous a fait rire.
en16|en|s k+|Vendredi soir, les enfants dorment ailleurs et la maison est à nous jusqu'à dimanche. Tu aimerais qu'on organise ça bientôt ?|Un week-end sans enfants à la maison : grasse matinée, repas tardifs et temps pour nous.
c_en17|en|c k+|Une soirée sans enfants, plutôt…|Sortir, voir du monde, rentrer tard|Rester profiter de la maison vide
en18|en|k+ !|Aimerais-tu qu'on parle de la façon dont on se soutient devant les enfants ?|Ne pas se contredire devant eux, et en reparler ensuite, à deux.
en19|en|k0 !|Est-ce que tu aimerais qu'on parle tranquillement de notre envie, ou non, d'avoir des enfants ?|Sans décision à prendre : juste où chacun en est aujourd'hui.
en20|en|k+ !|Est-ce que tu aimerais qu'on parle de l'idée d'agrandir la famille ?|Sans décision à prendre : l'envie, les craintes, le bon moment pour chacun.
en21|en|kb|Aimerais-tu qu'on refasse une vraie soirée en amoureux, comme avant la naissance ?|Une première sortie à deux : courte, pas loin, le téléphone à portée de main pour être rassurés.
en22|en|k+|Aimerais-tu qu'on fasse plus souvent appel à la famille ou aux amis pour souffler ?|Oser demander : une après-midi, une nuit, sans culpabiliser.

i101|i1||Aimerais-tu que je te masse longuement, de la nuque jusqu'aux pieds ?|Recevoir un massage complet à l'huile, nu(e), sans que cela doive aller plus loin.
i102|i1|m|Aimerais-tu me masser longuement, de la nuque jusqu'aux pieds ?|Donner un massage complet à l'huile, en prenant tout ton temps.
i103|i1||Est-ce que tu aimerais qu'on s'embrasse longtemps, comme au début, sans chercher à aller plus loin ?|Dix minutes de baisers sur le canapé, habillés, juste pour le plaisir.
c_i104|i1|c|Pour faire monter l'envie, plutôt…|La lenteur : des caresses qui prennent tout leur temps|La fougue : une envie soudaine, sans attendre
i105|i1||Aimerais-tu que je vienne t'enlacer par derrière pour t'embrasser dans le cou ?|Recevoir des baisers dans le cou, pendant que tu cuisines ou que tu te prépares.
i106|i1|m|Aimerais-tu venir m'enlacer par derrière pour m'embrasser dans le cou ?|Donner des baisers dans le cou, par surprise.
i107|i1||Est-ce que tu aimerais qu'on prenne un bain ensemble, à la lumière des bougies ?|L'eau chaude, de la musique douce, l'un adossé contre l'autre.
i108|i1||Aimerais-tu qu'on dorme plus souvent nus l'un contre l'autre ?|Peau contre peau toute la nuit, simplement pour la chaleur.
i109|i1||Aimerais-tu que je te caresse les cheveux jusqu'à ce que tu t'endormes ?|Recevoir des caresses dans les cheveux, la tête posée sur moi.
i110|i1|m|Aimerais-tu me caresser les cheveux jusqu'à ce que je m'endorme ?|Donner des caresses dans les cheveux, sans rien attendre.
i111|i1||Est-ce que ça te plairait qu'on prenne notre douche ensemble plus souvent ?|Se savonner l'un l'autre, se laver les cheveux, prendre son temps.
i112|i1||Aimerais-tu que je te déshabille lentement, vêtement après vêtement ?|Être déshabillé(e) par l'autre, avec des baisers à chaque bouton.
i113|i1|m|Aimerais-tu me déshabiller lentement, vêtement après vêtement ?|Déshabiller l'autre, en prenant le temps de regarder.
i114|i1|s|Je mets une musique douce, j'éteins la lumière et je t'invite à danser, peau contre peau. Tu viens ?|Un slow à la maison, nus ou presque, sans autre but que d'être collés.
i115|i1||Est-ce que tu aimerais qu'on fasse l'amour très lentement, en prenant tout notre temps ?|Une soirée entière pour cela : pas d'horloge, pas d'objectif.
i116|i1||Aimerais-tu que je couvre tout ton corps de baisers, sans rien oublier ?|Recevoir des baisers de la tête aux pieds, sans que tu aies rien à faire.
i117|i1|m|Aimerais-tu couvrir tout mon corps de baisers, sans rien oublier ?|Donner des baisers de la tête aux pieds, lentement.
i118|i1|ks|Est-ce que tu aimerais qu'on passe une matinée entière au lit, rien que nous deux ?|Câlins, café, re-câlins : on ne se lève que pour manger.
i119|i1|kb kp|Aimerais-tu qu'on profite d'une sieste du petit pour un moment tendre, sans regarder l'heure ?|Une parenthèse à deux en pleine journée, porte fermée.
i120|i1||Aimerais-tu que je te murmure à l'oreille ce que j'aime chez toi pendant qu'on se câline ?|Entendre des mots doux, tout bas, tout près.
i121|i1|m|Aimerais-tu me murmurer à l'oreille ce que tu aimes chez moi pendant qu'on se câline ?|Dire des mots doux, tout bas, tout près.
i122|i1||Est-ce que tu aimerais qu'on se regarde dans les yeux, sans parler, pendant une longue minute ?|Assis face à face ou allongés : simplement se regarder.
c_i123|i1|c|Le meilleur moment pour un câlin, plutôt…|Le matin, au réveil|Le soir, avant de dormir
i124|i1||Aimerais-tu que je caresse ton dos nu du bout des doigts, longuement ?|Recevoir des caresses très légères, allongé(e) sur le ventre.
i125|i1|m|Aimerais-tu caresser mon dos nu du bout des doigts, longuement ?|Donner des caresses très légères, jusqu'à faire frissonner l'autre.
i126|i1||Est-ce que tu aimerais qu'on reste enlacés longtemps après l'amour, sans se relever ?|Rester l'un contre l'autre, parler tout bas ou s'endormir ainsi.
i127|i1|hD|Aimerais-tu qu'on s'écrive ce qu'on fera quand on se retrouvera ?|Des messages qui font monter l'impatience jusqu'aux retrouvailles.
i128|i1|k+|Est-ce que tu aimerais qu'on mette un verrou à notre chambre pour être vraiment tranquilles ?|Ne plus guetter la porte : un petit loquet change tout.

i201|i2||Aimerais-tu que ce soit moi qui vienne vers toi plus souvent ?|Que je prenne l'initiative : un geste, un regard appuyé, un message.
i202|i2|m|Aimerais-tu venir vers moi plus souvent quand tu as envie de moi ?|Prendre l'initiative, sans attendre que ce soit l'autre.
i203|i2|s|En pleine journée, tu reçois un message de moi qui te dit exactement ce dont j'ai envie ce soir. Tu aimerais ?|Des messages suggestifs échangés dans la journée, pour faire monter le désir jusqu'au soir.
i204|i2||Aimerais-tu que je te bande les yeux pour te caresser sans que tu saches ce qui vient ?|Avoir les yeux bandés, allongé(e), et te laisser surprendre.
i205|i2|m|Aimerais-tu me bander les yeux et me caresser à ta façon, sans que je sache ce qui vient ?|Bander les yeux de l'autre et mener le jeu.
i206|i2|s|Tu es allongé(e), les yeux bandés. Je fais glisser sur ta peau une plume, un glaçon, un foulard de soie, et tu devines. Ça te tente ?|Recevoir des caresses avec des objets : plume, glaçon, soie, pinceau, souffle chaud.
i207|i2|m|Aimerais-tu me faire deviner, les yeux bandés, ce que tu fais glisser sur ma peau ?|Caresser l'autre avec des objets : plume, glaçon, soie, pinceau, souffle chaud.
i208|i2||Est-ce que tu aimerais qu'on se retrouve ailleurs que dans notre lit ?|Faire l'amour sur le canapé, sous la douche, dans la cuisine, ou le temps d'une nuit d'hôtel.
i209|i2||Aimerais-tu que je porte quelque chose choisi exprès pour toi ?|Voir l'autre en lingerie ou dans une tenue que tu aimes particulièrement.
i210|i2|m|Aimerais-tu porter quelque chose choisi exprès pour moi ?|Porter de la lingerie ou une tenue qui plaît particulièrement à l'autre.
i211|i2||Est-ce que tu aimerais qu'on se dise plus librement ce qui nous plaît pendant l'amour ?|Guider l'autre par des mots simples : « plus doucement », « continue », « là ».
i212|i2||Aimerais-tu que je me déshabille pour toi, lentement, pendant que tu me regardes ?|Recevoir un strip-tease, installé(e) confortablement.
i213|i2|m|Aimerais-tu te déshabiller pour moi, lentement, pendant que je te regarde ?|Faire un strip-tease pour l'autre.
i214|i2||Est-ce que tu aimerais qu'on fasse durer les caresses beaucoup plus longtemps avant d'aller plus loin ?|Des préliminaires d'une demi-heure, voire d'une soirée.
i215|i2||Aimerais-tu que mes baisers remontent lentement le long de l'intérieur de tes cuisses ?|Recevoir des baisers à l'intérieur des cuisses, en prenant le temps.
i216|i2|m|Aimerais-tu faire remonter tes baisers lentement le long de l'intérieur de mes cuisses ?|Donner des baisers à l'intérieur des cuisses, en faisant durer l'attente.
c_i217|i2|c|Pour l'ambiance, plutôt…|Une lumière tamisée, pour bien se voir|Le noir complet, pour tout ressentir
i218|i2||Aimerais-tu que je guide ta main pour te montrer exactement ce que j'aime ?|Être guidé(e) par la main de l'autre.
i219|i2|m|Aimerais-tu guider ma main pour me montrer exactement ce que tu aimes ?|Guider la main de l'autre, sans un mot.
i220|i2||Est-ce que ça te tenterait une soirée où tout est permis, sauf d'aller jusqu'au bout ?|Baisers, caresses, massages : tout, sauf la pénétration, pour faire monter le désir.
i221|i2||Aimerais-tu qu'on fasse l'amour sous la douche ?|L'eau chaude, la buée, et un tapis antidérapant pour ne penser à rien d'autre.
i222|i2||Aimerais-tu que je te caresse longuement, avec la main, là où tu es le plus sensible ?|Être caressé(e) entre les jambes par l'autre, sans se presser.
i223|i2|m|Aimerais-tu me caresser longuement, avec la main, là où je suis le plus sensible ?|Caresser l'autre entre les jambes, en suivant ses réactions.
i224|i2|s|Je réserve une chambre d'hôtel dans notre propre ville, juste pour une nuit, et je t'y donne rendez-vous. Tu viens ?|Une nuit d'hôtel à dix minutes de chez nous, comme deux amants.
i225|i2||Est-ce que tu aimerais qu'on mette de la musique pendant l'amour ?|Une liste de morceaux préparée ensemble, rien que pour ces moments.
i226|i2||Aimerais-tu m'entendre davantage pendant l'amour ?|Que l'autre se retienne moins : soupirs, gémissements, mots.
i227|i2|m|Aimerais-tu te laisser aller à faire plus de bruit pendant l'amour ?|Te retenir moins : soupirs, gémissements, mots.
i228|i2||Est-ce que tu aimerais qu'on essaie une position qu'on n'a jamais essayée ?|On en choisit une ensemble, et on a le droit de rire si c'est raté.
i229|i2|!|Aimerais-tu qu'on parle tranquillement du rythme de nos moments intimes ?|Ce qui convient à chacun, sans reproche : plus souvent, moins souvent, autrement.
i230|i2|k+|Aimerais-tu qu'on se donne rendez-vous dans la semaine pour un moment intime, plutôt que d'attendre l'occasion ?|Avec des enfants, l'envie spontanée se fait rare : un créneau choisi à deux, que l'on attend avec impatience.
i231|i2||Aimerais-tu que j'embrasse et caresse ta poitrine plus longuement ?|Recevoir des baisers et des caresses sur les seins ou le torse, tétons compris.
i232|i2|m|Aimerais-tu embrasser et caresser ma poitrine plus longuement ?|Donner des baisers et des caresses sur les seins ou le torse, tétons compris.

i301|i3||Aimerais-tu que je prenne tout mon temps pour te donner du plaisir avec ma bouche ?|Recevoir du sexe oral, longuement.
i302|i3|m|Aimerais-tu prendre tout ton temps pour me donner du plaisir avec ta bouche ?|Donner du sexe oral, longuement.
i303|i3||Est-ce que tu aimerais qu'on se donne du plaisir avec la bouche en même temps ?|Le 69 : allongés tête-bêche, chacun s'occupe de l'autre.
i304|i3||Aimerais-tu que ma bouche t'accompagne jusqu'au bout du plaisir ?|Recevoir du sexe oral jusqu'à l'orgasme.
i305|i3|m|Aimerais-tu m'accompagner avec ta bouche jusqu'au bout du plaisir ?|Donner du sexe oral jusqu'à l'orgasme.
i306|i3||Est-ce que tu aimerais qu'on choisisse ensemble un jouet à utiliser tous les deux ?|Un vibromasseur ou un anneau vibrant, choisi à deux, en boutique ou en ligne.
i307|i3||Aimerais-tu que j'utilise un jouet vibrant sur toi pendant nos caresses ?|Recevoir les vibrations d'un jouet sur les zones sensibles.
i308|i3|m|Aimerais-tu utiliser un jouet vibrant sur moi pendant nos caresses ?|Utiliser un vibromasseur sur l'autre, en suivant ses réactions.
i309|i3||Aimerais-tu que je t'attache les poignets avec un foulard et que je décide de la suite ?|Être attaché(e) avec un lien souple qui se défait vite ; un mot convenu arrête tout.
i310|i3|m|Aimerais-tu m'attacher les poignets avec un foulard et décider de la suite ?|Attacher l'autre avec un lien souple qui se défait vite ; un mot convenu arrête tout.
i311|i3||Est-ce que tu aimerais qu'on fasse l'amour devant un miroir, pour se voir ?|Un grand miroir près du lit, et le plaisir de se regarder faire.
i312|i3||Aimerais-tu me regarder me donner du plaisir devant toi ?|Regarder l'autre se caresser : une façon aussi d'apprendre ce qu'il aime.
i313|i3|m|Aimerais-tu te donner du plaisir devant moi, pendant que je te regarde ?|Te caresser devant l'autre.
i314|i3|s|On se donne rendez-vous dans un bar en faisant semblant de ne pas se connaître, et tu dois me séduire. Tu joues ?|Un jeu de rôle : deux inconnus qui se rencontrent, et la soirée qui s'ensuit.
i315|i3||Aimerais-tu que je te dise des mots plus crus pendant l'amour ?|Entendre un langage plus direct ; on se dit avant les mots qui plaisent et ceux qui blessent.
i316|i3|m|Aimerais-tu me dire des mots plus crus pendant l'amour ?|Employer un langage plus direct, dans les limites fixées ensemble.
i317|i3||Est-ce que l'idée de s'arrêter sur un chemin isolé, en voiture, te tente ?|Faire l'amour dans la voiture, comme des adolescents, à l'abri des regards.
i318|i3||Aimerais-tu qu'on fasse l'amour debout, sans prendre le temps d'aller jusqu'au lit ?|Contre un mur ou une porte, dans l'élan.
i319|i3||Est-ce que tu aimerais qu'on fasse plus souvent l'amour l'un derrière l'autre ?|La levrette, ou allongés en cuillère pour une version plus douce.
i320|i3||Aimerais-tu que je décide de tout pendant une soirée, et que tu te laisses guider ?|Se laisser mener par l'autre, dans les limites convenues.
i321|i3|m|Aimerais-tu décider de tout pendant une soirée, pendant que je me laisse guider ?|Mener le jeu de bout en bout, dans les limites convenues.
i322|i3||Aimerais-tu recevoir de moi une photo suggestive dans la journée ?|Une photo rien que pour toi, à effacer ensuite si l'un de nous le demande.
i323|i3|m|Aimerais-tu m'envoyer une photo suggestive dans la journée ?|Une photo rien que pour l'autre, à effacer ensuite si l'un de vous le demande.
i324|i3||Est-ce que ça te tenterait qu'on regarde un film érotique ensemble ?|Choisi à deux, pour voir ce qui nous inspire.
i325|i3||Aimerais-tu que je te donne une petite fessée dans le feu de l'action ?|Recevoir des tapes sur les fesses, du léger au plus appuyé selon ton envie.
i326|i3|m|Aimerais-tu me donner une petite fessée dans le feu de l'action ?|Donner des tapes sur les fesses, en commençant doucement.
i327|i3||Est-ce que tu aimerais un moment rapide et intense, à l'improviste, de temps en temps ?|Cinq minutes volées avant de partir ou en rentrant, sans préparation.
i328|i3|hD|Aimerais-tu qu'on se retrouve en appel vidéo pour un moment coquin quand on est loin ?|Se montrer, se parler, se donner du plaisir chacun de son côté, ensemble.
i329|i3||Est-ce que tu aimerais qu'on se lise un texte érotique à voix haute ?|Une nouvelle choisie ensemble, lue à tour de rôle, au lit.
i330|i3||Aimerais-tu que je te réveille parfois par des caresses très intimes ?|Être réveillé(e) ainsi ; à ne faire que si vous vous êtes dit oui ici.
i331|i3|m|Aimerais-tu me réveiller parfois par des caresses très intimes ?|Réveiller l'autre ainsi ; à ne faire que si vous vous êtes dit oui ici.

i401|i4||Aimerais-tu t'installer au-dessus de mon visage et me laisser te donner du plaisir ainsi ?|Facesitting : tu es à califourchon au-dessus de moi, et c'est toi qui guides.
i402|i4|m|Aimerais-tu que je m'installe au-dessus de ton visage pour que tu me donnes du plaisir ainsi ?|Facesitting : je suis au-dessus de toi ; tu dois pouvoir respirer librement et m'arrêter d'un geste.
i403|i4||Aimerais-tu qu'on inverse les rôles, et que ce soit elle qui vienne en lui avec un jouet porté à la taille ?|Pegging : la femme pénètre l'homme avec un gode-ceinture. Douceur, lubrifiant, et on avance au rythme de celui qui reçoit.
i404|i4||Aimerais-tu porter sous tes vêtements un petit jouet dont j'aurais la télécommande, le temps d'un dîner ?|Un vibromasseur discret, déclenché à distance par l'autre.
i405|i4|m|Aimerais-tu tenir la télécommande d'un petit jouet que je porterais sous mes vêtements, le temps d'un dîner ?|Déclencher à distance un vibromasseur discret porté par l'autre.
i406|i4||Est-ce que l'idée d'inviter un autre homme à nous rejoindre te plaît ?|Un trio avec un homme en plus. Tu peux répondre pour le fantasme seulement : un match ouvre la discussion, il n'engage à rien.
i407|i4||Est-ce que l'idée d'inviter une autre femme à nous rejoindre te plaît ?|Un trio avec une femme en plus. Tu peux répondre pour le fantasme seulement : un match ouvre la discussion, il n'engage à rien.
i408|i4||Est-ce que tu aimerais qu'on se raconte, juste en paroles, un scénario avec quelqu'un d'autre ?|Un fantasme dit à voix haute pendant l'amour, sans aucun projet de le vivre.
i409|i4|s|On en parle longuement, on fixe nos limites, puis on invite un homme de confiance à nous rejoindre un soir. Tu te vois le vivre ?|Passer du fantasme à la réalité avec un homme en plus : règles claires, et le droit de tout arrêter.
i410|i4|s|On en parle longuement, on fixe nos limites, puis on invite une femme de confiance à nous rejoindre un soir. Tu te vois le vivre ?|Passer du fantasme à la réalité avec une femme en plus : règles claires, et le droit de tout arrêter.
i411|i4||Est-ce que l'idée d'aller voir ensemble l'ambiance d'un club libertin, juste pour regarder, t'intrigue ?|Y aller à deux en simples curieux ; beaucoup de clubs accueillent les couples qui ne participent pas.
i412|i4||Est-ce que l'idée d'être regardés par quelqu'un pendant qu'on fait l'amour t'attire ?|Être vus par une personne choisie, qui ne fait que regarder.
i413|i4||Est-ce que l'idée de regarder un autre couple, avec son accord, t'attire ?|Voir sans participer, dans un club ou avec un couple de confiance.
i414|i4||Est-ce que l'idée d'un échange avec un autre couple, le temps d'une soirée, te tente ?|Échangisme, ou côte à côte en restant chacun avec son partenaire. En parler n'engage à rien.
i415|i4||Aimerais-tu que je t'attache au lit, bras et jambes, et que je prenne tout mon temps ?|Être attaché(e) aux quatre coins du lit, avec des liens souples et un mot pour tout arrêter.
i416|i4|m|Aimerais-tu m'attacher au lit, bras et jambes, et prendre tout ton temps ?|Attacher l'autre aux quatre coins du lit ; on ne laisse jamais la personne seule.
i417|i4||Aimerais-tu que je te donne des ordres et que tu obéisses, le temps d'un jeu ?|Jeu de domination : recevoir des ordres, dans un cadre fixé ensemble.
i418|i4|m|Aimerais-tu me donner des ordres auxquels j'obéirais, le temps d'un jeu ?|Jeu de domination : donner des ordres, dans un cadre fixé ensemble.
i419|i4||Aimerais-tu que j'explore avec douceur une zone plus secrète de ton corps ?|Recevoir des caresses anales avec les doigts, sans jamais forcer.
i420|i4|m|Aimerais-tu explorer avec douceur une zone plus secrète de mon corps ?|Donner des caresses anales avec les doigts, sans jamais forcer.
i421|i4||Est-ce que tu aimerais qu'on essaie, tout en douceur, une pénétration plus intime ?|Pénétration anale : du temps, beaucoup de lubrifiant, et la personne qui reçoit guide le rythme.
i422|i4||Aimerais-tu que ma bouche descende plus bas que d'habitude, là où c'est le plus intime ?|Recevoir un anulingus : une caresse de l'anus avec la langue.
i423|i4|m|Aimerais-tu que ta bouche descende plus bas que d'habitude, là où c'est le plus intime ?|Donner un anulingus : une caresse de l'anus avec la langue.
i424|i4||Est-ce que tu aimerais qu'on se filme, pour un souvenir rien qu'à nous deux ?|Une vidéo gardée à l'abri, effacée dès que l'un de nous le demande.
i425|i4||Aimerais-tu que je te fasse attendre le plus longtemps possible avant de te laisser venir ?|Retarder l'orgasme : s'approcher, s'arrêter, recommencer.
i426|i4|m|Aimerais-tu me faire attendre le plus longtemps possible avant de me laisser venir ?|Retarder l'orgasme de l'autre : l'approcher, s'arrêter, recommencer.
i427|i4||Est-ce que tu aimerais essayer un petit jouet conçu pour cette zone plus secrète ?|Plug anal : petite taille, base évasée, beaucoup de lubrifiant, sans jamais forcer.
i428|i4||Aimerais-tu que je te bande les yeux et que je t'attache, pour ne plus rien contrôler ?|Yeux bandés et poignets liés à la fois : s'abandonner complètement, avec un mot pour tout arrêter.
i429|i4|m|Aimerais-tu me bander les yeux et m'attacher, pour que je ne contrôle plus rien ?|Bander les yeux de l'autre et l'attacher ; rester attentif à chacune de ses réactions.
`;

/* Lecture du tableau ci-dessus. */
(function () {
  const list = []; const pairs = []; let prev = null;
  window.QRAW.split('\n').forEach((line) => {
    line = line.trim(); if (!line) return;
    const f = line.split('|').map((x) => x.trim()); const opts = f[2] ? f[2].split(/\s+/) : [];
    const q = { id: f[0], cat: f[1], type: opts.includes('c') ? 'c' : (opts.includes('s') ? 's' : 'q'), text: f[3],
      sens: opts.includes('!'), cond: opts.filter((o) => /^[hka]/.test(o)) };
    if (q.type === 'c') { q.a = f[4]; q.b = f[5]; q.detail = f[6] || 'Match si vous choisissez la même option.'; } else q.detail = f[4] || '';
    if (opts.includes('m') && prev) { q.pair = prev.id; prev.pair = q.id; pairs.push([prev.id, q.id]); }
    list.push(q); prev = q;
  });
  window.QLIST = list; window.PAIRS = pairs;
})();

/* Idées pour passer à l'action, par thème. */
window.IDEAS = {
  so: ["Sortez vos agendas et bloquez une date dans les quinze jours.", "Que chacun propose une option, puis tirez au sort.", "Celui ou celle qui en a le plus envie s'occupe de réserver."],
  ma: ["Essayez dès cette semaine, puis dites-vous ce que vous en avez pensé.", "Choisissez ensemble le jour qui s'y prête le mieux.", "Commencez petit : une seule fois, pour voir."],
  co: ["Commencez ce soir, tout simplement.", "Dites à l'autre pourquoi cela compte pour vous.", "Faites-en un petit rituel pendant une semaine."],
  en: ["Choisissez une date et la personne qui pourra vous aider.", "Essayez pendant deux semaines, puis faites le point.", "Commencez par la version la plus simple, dès ce week-end."],
  i1: ["Pourquoi pas ce soir ?", "Prévoyez un moment calme ce week-end, téléphones éteints.", "Laissez celui ou celle qui en a le plus envie tout préparer."],
  i2: ["Glissez-le dans votre prochaine soirée à deux.", "Dites-vous ce qui vous attire le plus là-dedans.", "Que l'un(e) de vous lance l'invitation par message cette semaine."],
  i3: ["Parlez-en d'abord : qu'est-ce qui vous attire, et comment l'imaginez-vous ?", "Choisissez un soir, et laissez monter l'envie d'ici là.", "Préparez ensemble ce dont vous avez besoin."],
  i4: ["Discutez d'abord de vos limites et choisissez un mot pour tout arrêter.", "Allez-y par étapes : en parler, puis essayer doucement.", "Renseignez-vous ensemble avant, et gardez le droit de changer d'avis."]
};

/* Couleur, fond de carte et pictogramme de chaque thème. */
window.CAT_STYLE = {
  so: { bg: '#DDE8F0', fg: '#2F4A5E', card: '#F3F8FB', icon: '<path d="M12 21s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10z"/><circle cx="12" cy="11" r="2"/>' },
  ma: { bg: '#E4EADC', fg: '#4F5E42', card: '#F5F8F1', icon: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-5h4v5"/>' },
  co: { bg: '#E9DDF0', fg: '#553A66', card: '#F8F3FB', icon: '<path d="M4 5h16v11h-9l-5 4v-4H4z"/>' },
  en: { bg: '#F6E6C4', fg: '#6E4E12', card: '#FCF6E6', icon: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="11" r="2"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M14.5 20c0-2 1.2-3.5 2.5-3.5s4 1 4 3.5"/>' },
  i1: { bg: '#F4D9CF', fg: '#8F4630', card: '#FCEFE8', icon: '<path d="M12 20s-7-4.4-7-9.6A4 4 0 0 1 12 8a4 4 0 0 1 7 2.4C19 15.6 12 20 12 20z"/>' },
  i2: { bg: '#F4D9CF', fg: '#8F4630', card: '#F8DFD3', icon: '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>' },
  i3: { bg: '#F4D9CF', fg: '#8F4630', card: '#F1C8B8', icon: '<path d="M12 3c4 4 6 7 6 11a6 6 0 0 1-12 0c0-2 1-4 2-5 1 2 2 2 2 2 0-3 1-6 2-8z"/>' },
  i4: { bg: '#F4D9CF', fg: '#8F4630', card: '#E5AB96', icon: '<path d="M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z"/>' }
};
