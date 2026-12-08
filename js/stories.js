/* Histoires guidées : une voix lit chaque étape, puis laisse le temps de la vivre.
   {R} = la personne qui reçoit, {G} = celle qui donne. « p » = secondes laissées après la lecture. */
window.STORIES = [
  {
    id: 'yeux', title: 'Les yeux fermés', level: 2, minutes: 12,
    intro: "Un bandeau, une plume, et tout le temps devant vous. L'un se laisse faire, l'autre suit la voix.",
    needs: 'Un foulard, une plume ou un pinceau doux',
    steps: [
      { t: "Installez-vous dans un endroit calme. Lumière douce, téléphones en silencieux. {G}, prends un foulard, et quelque chose de doux : une plume, un pinceau, ou simplement tes doigts. Si l'un de vous veut s'arrêter, il suffit de dire : pause.", p: 20 },
      { t: "{R}, allonge-toi sur le dos, les bras le long du corps, et ferme les yeux. {G}, noue délicatement le foulard sur ses yeux.", p: 25 },
      { t: "{R}, respire lentement. Tu n'as rien à faire, rien à décider. Laisse-toi simplement porter. {G}, pose une main chaude sur son ventre, et ne bouge plus. Respirez ensemble.", p: 30 },
      { t: "{G}, du bout des doigts, effleure son front, ses tempes, le contour de son visage. Très lentement, comme si tu le dessinais.", p: 40 },
      { t: "Descends le long du cou, jusqu'aux épaules. {R}, ne bouge pas. Contente-toi de sentir où vont ses mains.", p: 40 },
      { t: "{G}, prends la plume. Fais-la glisser sur l'intérieur de ses bras, du poignet jusqu'à l'épaule. Un bras, puis l'autre.", p: 45 },
      { t: "Maintenant, approche ta bouche de son cou, sans le toucher. Laisse-lui sentir ton souffle. Puis dépose un seul baiser, juste sous l'oreille.", p: 30 },
      { t: "{G}, déshabille {R} lentement, un vêtement à la fois. Entre chaque vêtement, un baiser sur la peau que tu viens de découvrir.", p: 60 },
      { t: "Reprends la plume. Promène-la sur son ventre, ses hanches, l'intérieur de ses cuisses. Approche-toi de là où {R} t'attend, puis éloigne-toi. Encore une fois.", p: 60 },
      { t: "{R}, sans ouvrir les yeux, dis à voix basse où tu veux sentir ses mains maintenant. {G}, écoute, et fais exactement ce qui t'est demandé, aussi lentement que possible.", p: 75 },
      { t: "{G}, remplace tes mains par ta bouche. Prends tout ton temps. {R}, guide d'un mot : plus doucement, continue, là.", p: 120 },
      { t: "La suite vous appartient. {R}, tu peux garder le bandeau, ou le retirer pour regarder {G} dans les yeux. Je vous laisse.", p: 0 }
    ]
  },
  {
    id: 'massage', title: 'Le massage qui dérive', level: 2, minutes: 12,
    intro: "Un vrai massage, lent et appuyé, qui glisse peu à peu vers autre chose, si vous en avez envie.",
    needs: 'Une huile de massage, une serviette, une pièce bien chauffée',
    steps: [
      { t: "Il vous faut une huile de massage, une serviette, et une pièce bien chauffée. {R}, déshabille-toi et allonge-toi sur le ventre. {G}, réchauffe l'huile entre tes mains. Un seul mot arrête tout : pause.", p: 30 },
      { t: "{G}, pose tes deux mains à plat en bas de son dos. Remonte lentement le long de la colonne, jusqu'aux épaules, puis redescends par les côtés. Recommence, sans te presser.", p: 60 },
      { t: "Attarde-toi sur les épaules et la nuque. Des pressions lentes, avec les pouces. {R}, laisse ta tête devenir lourde.", p: 60 },
      { t: "Descends vers le bas du dos. Tes mains s'élargissent, enveloppent les hanches, puis les fesses. Des mouvements amples, appuyés, qui prennent leur temps.", p: 60 },
      { t: "Continue le long des cuisses, jusqu'aux mollets, puis remonte. À chaque passage, tes mains remontent un peu plus haut à l'intérieur des cuisses. Un peu seulement.", p: 60 },
      { t: "{G}, penche-toi et embrasse le creux de ses reins. Laisse ta bouche remonter le long de sa colonne, jusqu'à la nuque.", p: 40 },
      { t: "{R}, retourne-toi, doucement. Garde les yeux fermés si tu veux. {G}, reprends de l'huile.", p: 20 },
      { t: "Masse sa poitrine, son ventre, en larges cercles. Tes mains passent tout près de là où {R} a envie de toi, sans s'y arrêter.", p: 60 },
      { t: "{R}, si tu as envie que ses mains aillent plus loin, dis simplement : oui. {G}, attends ce mot.", p: 15 },
      { t: "{G}, tes mains glissent maintenant là où elles sont attendues. Lentement. Observe son visage, sa respiration, et ajuste.", p: 120 },
      { t: "Échangez les rôles si vous en avez envie, ou laissez le massage devenir autre chose. Vous savez quoi faire. Bonne soirée.", p: 0 }
    ]
  },
  {
    id: 'ordres', title: 'À mes ordres', level: 3, minutes: 11,
    intro: "Ce soir, la voix décide. Elle donne ses consignes à l'un, puis à l'autre : un baiser, un vêtement, et la suite.",
    needs: 'Rien, sinon un peu de temps devant vous',
    steps: [
      { t: "Ce soir, c'est moi qui décide. Vous n'avez qu'une règle : faire ce que je dis, lentement. Et un seul mot pour tout arrêter : pause. Mettez-vous debout, face à face, à un pas l'un de l'autre.", p: 20 },
      { t: "Regardez-vous dans les yeux. Sans vous toucher. Sans parler. Tenez ce regard.", p: 30 },
      { t: "{G}, approche-toi, et embrasse {R}. Un seul baiser, long. Puis recule d'un pas.", p: 30 },
      { t: "{R}, à toi. Retire un vêtement à {G}. Un seul. Et embrasse l'endroit que tu viens de découvrir.", p: 40 },
      { t: "{G}, même chose. Un vêtement, un baiser.", p: 40 },
      { t: "Continuez ainsi, chacun votre tour, jusqu'à ce qu'il ne reste presque rien. Ne vous pressez pas : c'est moi qui donne le rythme.", p: 90 },
      { t: "{R}, assieds-toi au bord du lit. {G}, mets-toi à genoux devant {R}, et pose tes mains sur ses cuisses. Ne fais rien d'autre. Laisse monter l'attente.", p: 30 },
      { t: "{G}, embrasse l'intérieur de ses cuisses, en remontant. Arrête-toi juste avant d'arriver. Recommence de l'autre côté.", p: 60 },
      { t: "Maintenant, {G}, donne à {R} ce que ta bouche lui promettait. {R}, pose tes mains dans ses cheveux : c'est toi qui guides.", p: 120 },
      { t: "Stop. {G}, relève-toi. {R}, allonge {G} sur le lit. C'est ton tour de mener. Offre-lui ce que tu viens de recevoir, à ta manière.", p: 120 },
      { t: "Je n'ai plus d'ordre à vous donner, sauf un : ne vous arrêtez pas. Bonne nuit à vous deux.", p: 0 }
    ]
  }
];
