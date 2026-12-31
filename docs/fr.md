# Halifax Bus & Ferry

Les **prochains passages des bus et des ferries** en temps réel et l’**état
des deux ferries du port** (Alderney et Woodside) près de chez vous à Halifax
(Nouvelle-Écosse), dans Gladys.

Intégration non officielle : elle n’est ni affiliée à Halifax Transit ni à la
municipalité régionale d’Halifax, ni approuvée par elles. Elle ne porte aucun
de leurs logos : l’Open Government Licence – Halifax n’accorde aucun droit sur
les noms, armoiries, logos ou autres marques officielles de la municipalité.
« Halifax » dans le nom des appareils désigne la ville.

**Contains information licenced under the Open Government Licence—Halifax**
(mention demandée par la licence ;
[la licence](https://data-hrm.hub.arcgis.com/pages/open-data-licence)).

Elle a été testée sur les flux réels de la municipalité, jamais dans une vraie
maison : dites-nous sur le forum Gladys comment elle se comporte chez vous.

## Démarrer en 3 étapes

Aucune connaissance technique n’est nécessaire, et aucun compte : il n’y a
**rien à créer, aucune clé**.

1. **Vérifiez l’adresse de votre maison dans Gladys** : _Paramètres →
   Maisons_. La maison doit avoir une position sur la carte. L’intégration
   s’en sert pour trouver les arrêts près de chez vous. La position reste dans
   votre Gladys.
2. **Installez l’intégration** depuis le catalogue des intégrations, et
   acceptez l’accès à la position de la maison. Ouvrez sa page de
   configuration et cliquez sur **Enregistrer**, sans rien remplir.
3. Ouvrez l’onglet **Découverte** de l’intégration. Les 3 arrêts les plus
   proches de chez vous y sont proposés, avec leur nom et la direction de
   leurs lignes, par ex. « Halifax – Lemarchant St Before University Ave (10A
   → …) », ainsi que l’appareil **Halifax – Ferries**. Cliquez sur
   **Ajouter** sur chacun de ceux que vous voulez.

C’est tout. Vous avez maintenant les **prochains passages** à chaque arrêt et
l’état des ferries.

Le message en haut de la page de configuration dit quoi faire ensuite. Par
exemple : « Prêt : 3 arrêts et les lignes à ajouter. Ouvrez l’onglet
Découverte… ». Une fois les appareils ajoutés, il se termine par la mention
demandée par la licence des données.

Le nom des appareils commence par **Halifax –** : ils sont faciles à
retrouver dans la liste des appareils de Gladys. Vous pouvez les renommer
librement dans Gladys.

### Afficher les passages sur le tableau de bord

1. Ouvrez le tableau de bord, puis cliquez sur **Modifier**.
2. Ajoutez un widget et choisissez **Passages Halifax**.
3. Choisissez l’arrêt, puis enregistrez.

Le widget **État des ferries** s’ajoute de la même façon.

Les passages suivis en temps réel sont en vert. Les horaires prévus portent
un **~** et sont en gris : « ~12 min » veut dire « prévu dans 12 minutes ».
Quand il manque quelque chose à la liste, la carte le dit sous les passages.

## D’où viennent les passages

- **Bus et ferries** : les prévisions en temps réel de la municipalité
  (GTFS-Realtime, ouvert, sans clé, en HTTPS), lues une fois par minute pour
  tous vos arrêts à la fois. Elles sont reconstruites environ toutes les 15
  secondes ; à l’intervalle le plus court (30 secondes), l’intégration les lit
  environ toutes les 30 secondes, jamais plus souvent que toutes les 26
  secondes.
- **Passages pas encore annoncés** : la municipalité annonce la plupart des bus une
  vingtaine de minutes avant leur départ du premier arrêt, et peu d’entre eux une heure
  avant. Les autres viennent des **horaires** de l’arrêt (en gris, avec un **~**). Un bus n’apparaît qu’une fois : dès qu’il est suivi, sa
  prévision remplace l’heure prévue. Un bus en retard à son premier arrêt quitte
  la liste 30 secondes après son heure prévue, et revient quand la municipalité le suit. Une
  course annulée, un bus déjà passé en avance et un bus qui finit sa course à
  votre arrêt ne sont pas affichés.
- **Les ferries ne sont pas suivis en direct** : leurs passages viennent des horaires
  (**~**), même si une traversée est en retard ou annulée. Regardez aussi l’**état des
  ferries** et, dans une scène, prenez « Passage imminent (au choix) » avec « Aussi les
  passages prévus, non suivis ».
- **Les horaires, les directions** (avec la destination que le flux donne à chaque
  trajet) **et les descriptions des arrêts** viennent de
  Transitous, un service communautaire gratuit. Chacun de vos arrêts l’interroge
  une fois par demi-heure (48 requêtes par jour), un terminus à plusieurs quais, comme
  Bridge Terminal (10001), deux fois (96) ; un arrêt filtré sur une ligne
  dans un grand terminus, jusqu’à trois fois de plus, pour trouver une ligne rare.
  Les arrêts suggérés et ceux que vous cherchez le sont environ une fois par jour.
  Un redémarrage de l’intégration le réinterroge.
- **Si les horaires ne répondent pas**, ou ne couvrent pas ce jour, les bus suivis
  restent affichés, avec « (liste incomplète) » dans le résumé. Si aucun bus suivi
  n’arrive non plus, l’arrêt dit que les passages sont inconnus, jamais « aucun
  passage » à tort. Les horaires sont redemandés quelques minutes plus tard, puis de
  moins en moins souvent tant que la panne dure (toutes les 6 heures au plus long). Un arrêt
  refusé alors que les autres ont leur réponse est redemandé après 5 minutes, puis 10,
  20 et 30.
- **État des ferries** : les alertes de service de la municipalité, lues
  toutes les 2 minutes.

Quand le serveur répond par une erreur, est surchargé (HTTP 429, 5xx) ou ne
répond pas, l’intégration le laisse tranquille une minute, puis 2, 4… jusqu’à 6
heures, ou plus longtemps si le serveur le demande (`Retry-After`, plafonné à 6
heures). Cette pause survit à un redémarrage de l’intégration. Une lecture ratée
ne change rien aux appareils ; après environ 3 minutes (3 lectures ratées de
suite au moins), ils affichent 999 et une ligne vide (arrêts), `Inconnu`
(ferries) et « Pas de données pour l’instant » dans le résumé, et la ligne
d’état de l’intégration dit quand aura lieu le prochain essai, jusqu’à la
prochaine bonne lecture. Une ligne perturbée ou rétablie entre-temps lance ses
scènes à cette lecture. Au-delà de 5 minutes, le déclencheur de passage
n’annonce pas en retard les seuils franchis entre-temps. Les widgets et les
actions de scène le disent aussi.

**Les flux peuvent être retirés.** La municipalité peut ajouter, supprimer ou
modifier ses jeux de données sans préavis, ou en restreindre l’accès. Si un flux
disparaît (HTTP 404 ou 410, une page web ou un document d’erreur servi à sa
place, une redirection en boucle) ou est refusé (HTTP 401 ou 403), les appareils
affichent 999 / `Inconnu` après environ 3 minutes, jamais les derniers passages,
et la ligne d’état dit que le flux a disparu ou est refusé, avec le lien vers la
page des données ouvertes. L’intégration le relit ensuite après 5 minutes, 10,
30, puis une fois par heure, jusqu’à son retour. Surveillez alors les mises à
jour de cette intégration.

**Un flux arrêté.** Si le flux temps réel n’est plus mis à jour depuis plus de
30 minutes, aucun passage n’est affiché et les arrêts échouent avec un message
(999 après environ 3 minutes). La nuit, un flux sans aucun trajet est normal :
les arrêts affichent les horaires.

## Surveiller d’autres arrêts (travail, école…)

Pour un arrêt loin de chez vous :

1. En bas de la page de configuration, cliquez sur **Chercher un arrêt**.
   Tapez une rue, un terminus ou le numéro de l’arrêt, par ex. « Spring
   Garden » ou « Quinpool Beech ».
2. La réponse liste les arrêts avec leur numéro et la direction de leurs
   lignes, par ex. `8331 — Spring Garden Rd Before Queen St (1 → …)`.
3. Copiez le numéro (`8331`) dans **Arrêts**, enregistrez, puis ajoutez
   l’arrêt dans l’onglet **Découverte**.

Le numéro est celui du panneau de l’arrêt (4 caractères, par ex. 8331),
aussi à la fin du nom de l’arrêt dans les horaires (« … (8331) »). Chaque quai
d’un terminus a son propre numéro (Bridge Terminal Bay 1 est `7601`) ; le
terminus lui-même en a un aussi, qui couvre tous ses quais (`10001` pour
Bridge Terminal). Les arrêts des ferries sont `1073` (Halifax), `1074`
(Alderney) et `1075` (Woodside).

### Pour aller plus loin

Le champ **Arrêts** accepte plusieurs numéros séparés par des virgules, un
filtre de lignes après `@` et un nom après `:`.

| Saisie                  | Signification                                |
| ----------------------- | -------------------------------------------- |
| `8331`                  | toutes les lignes qui passent à l’arrêt 8331 |
| `8331@1`                | la ligne 1 seulement                         |
| `8331@1\|10A`           | les lignes 1 et 10A                          |
| `8331@1:Bus du travail` | la ligne 1, affichée « Bus du travail »      |
| `10001`                 | Bridge Terminal, tous les quais              |
| `1074`                  | l’arrêt du ferry d’Alderney                  |
| `7144`                  | Lemarchant St Before University Ave          |

Les lignes sont nommées par leur numéro, comme sur les panneaux : `1`, `10A`,
`320`. Les ferries sont `Alderney Ferry` et `Woodside Ferry`.

## Ce que contient chaque appareil

**Arrêt :**

- **Prochain passage**, **Passage 2**… : les minutes d’attente, pour un bus suivi
  ou, à défaut, prévu. 999 veut dire aucun passage dans les 16 prochaines heures,
  ni en direct ni à l’horaire, ou pas de données pour l’instant (le résumé dit
  lequel des deux).
- **Ligne du prochain passage**… : la ligne (« 1 », « 10A », « Alderney
  Ferry »).
- **Prochains passages** : un résumé, ex. `1 3 min · 10A ~25 min` (« ~ » : prévu,
  non suivi).

**Ferries :** pour chaque ferry (Alderney, Woodside), un **état** (`Normal`,
`Perturbé`, `Avis` ou `Inconnu`) et le **message** de l’alerte. Une alerte
sur toute la ligne sans service, avec un service réduit ou de gros retards est
une perturbation ; toute autre annonce est un avis. La plupart des alertes du
flux nomment une ligne et un arrêt (un arrêt fermé pour travaux, un détour).
Un ferry ne s’arrête qu’à ses deux terminaux : une alerte qui nomme un ferry
et l’un de ses terminaux compte comme une alerte sur tout le ferry, une
perturbation quand son effet est sans service, service réduit ou gros
retards, ou quand son texte dit que les traversées sont annulées ou
suspendues (« cancelled », « canceled », « cancellations », « suspended »,
« no service », « not running ») ; un avis sinon, ou quand il dit que le service a
repris (« service has resumed »). Une alerte qui ne nomme ni ligne ni arrêt compte
pour le ferry que son texte nomme, ou pour les deux s’il dit seulement « ferry ». `Inconnu` : le flux des
alertes a plus de 10 minutes (son message le dit ; à la 3e lecture de suite,
la ligne d’état aussi), ou n’a
pas été lu depuis un moment. Lu le 2026-12-20, le flux ne contenait aucune
alerte de ferry : la façon dont la municipalité annonce un ferry annulé pour
la météo n’a pas encore été vue.

## Scènes

**Déclencheurs :**

- **Passage imminent** : un bus **suivi en direct** descend sous 1, 2, 3, 5, 10 ou
  15 minutes. Exemple : « quand le 1 est à 5 minutes, allumer l’entrée ». Vos
  scènes existantes continuent de fonctionner, sans rien changer.
- **Passage imminent (au choix)** : le même, avec un choix de plus, **Passages
  pris en compte**. « Suivis en direct seulement », le réglage de départ, est le
  déclencheur ci-dessus. « Aussi les passages prévus, non suivis » compte aussi les
  heures marquées **~** : la scène peut alors partir pour un bus qui passera bien
  plus tard, ou déjà passé en avance.
- Pour les deux :
  - À chaque passage, un bus ne lance qu’une fois la scène pour un même nombre de
    minutes, même si son heure oscille, ou s’il est d’abord prévu puis suivi (redémarrer
    l’intégration l’oublie). Si Gladys refuse l’événement, il est renvoyé une seule
    fois, à la lecture suivante, s’il est encore vrai.
  - Un bus déjà sous ce nombre de minutes quand il arrive dans la liste ne lance
    pas la scène, ni un bus déjà parti.
  - Quand la municipalité cesse de suivre un bus en approche, son heure prévue compte de
    nouveau pour « Aussi les passages prévus, non suivis », si le bus en était à
    2 minutes au plus.
  - **Ligne** : écrivez-la exactement comme sur le tableau, majuscules comprises
    (`1`, `10A`). « 10a » ne lance jamais la scène.
  - La scène reçoit l’arrêt, la ligne, les minutes, **Suivi en direct** (oui/non) et
    **Suivi ou prévu** (en toutes lettres).
- **État d’une ligne modifié** : un ferry est perturbé, revient à la normale
  ou reçoit un avis. Exemple : « si le ferry d’Alderney est perturbé,
  m’envoyer un message ».

**Actions :**

- **Lire les prochains passages** : ex. un message chaque matin « Votre 1
  passe dans {{minutes}} minutes ({{timing}}) ». Elle donne le premier passage même
  quand il est seulement prévu : **Suivi en direct** et **Suivi ou prévu** le disent,
  **Suivant suivi en direct** le dit pour le suivant. L’action échoue, plutôt que de
  répondre « 0 passage », quand la ligne demandée peut manquer à la liste.
- **Lire l’état d’une ligne** : renvoie l’état, le message Halifax et
  `normal` (vrai ou faux).

## Dépannage

| Message ou symptôme                                                          | Que faire                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| « indiquez l’adresse de votre maison »                                       | _Paramètres → Maisons_ : placez la maison sur la carte, puis enregistrez à nouveau la configuration.                                                                                                                              |
| « Gladys n’a pas partagé la position de votre maison »                       | Réinstallez l’intégration en acceptant l’accès à la position, ou tapez des numéros d’arrêt.                                                                                                                                       |
| Rien dans l’onglet Découverte                                                | Lisez le message de la page de configuration : il dit ce qui manque.                                                                                                                                                              |
| « L’arrêt … n’est pas dans la liste des arrêts Halifax »                     | Vérifiez le numéro sur le panneau. Un arrêt tout neuf arrive avec la version suivante de l’intégration.                                                                                                                           |
| « Halifax a mal répondu ces derniers temps : prochain essai dans … »         | Rien à faire : l’intégration réessaie seule à ce moment ; les appareils affichent 999 / `Inconnu`.                                                                                                                                |
| « Le flux de données ouvertes de Halifax a disparu »                         | La municipalité a retiré ou déplacé le flux : surveillez les mises à jour de cette intégration.                                                                                                                                   |
| « Le serveur de données ouvertes de Halifax refuse le flux »                 | La municipalité a restreint l’accès au flux : surveillez les mises à jour de cette intégration.                                                                                                                                   |
| « … n’est plus mis à jour depuis … min »                                     | Le flux de la municipalité est arrêté : rien à faire, les appareils reviennent avec lui.                                                                                                                                          |
| « (liste incomplète) », « Le service d’horaires (Transitous) ne répond pas » | Rien à faire : les bus suivis restent affichés. Les horaires sont redemandés, de moins en moins souvent tant que la panne dure (toutes les 6 heures au plus long).                                                                |
| « … n’est pas daté » ou « … plus mis à jour », pendant des jours             | Vérifiez l’heure de la machine qui fait tourner Gladys : 30 minutes d’avance font passer un flux frais pour arrêté, 5 minutes de retard pour un flux du futur.                                                                    |
| Un arrêt reste à 999                                                         | Aucun passage dans les 16 prochaines heures, ou un filtre de lignes qui ne correspond à aucune ligne de l’arrêt. À Bridge Terminal et Mumford Terminal, un filtre sur une ligne rare ne voit que les 5 prochaines heures environ. |
| La scène « Passage imminent » ne part pas                                    | Le bus n’était pas suivi en direct (**~**) : prenez « Passage imminent (au choix) » et choisissez « Aussi les passages prévus, non suivis ». Ou la **Ligne** n’est pas écrite comme sur le tableau (`10A`, pas `10a`).            |

## Vie privée, données et licences

- La position de la maison sert seulement à chercher les arrêts proches, dans
  la liste d’arrêts livrée avec l’intégration : elle n’est envoyée nulle part.
- Données : le GTFS statique de Halifax Transit (la liste des arrêts, mise à
  jour à chaque version), le temps réel et les alertes de service, publiés par
  la municipalité régionale d’Halifax sur son
  [portail de données ouvertes](https://data-hrm.hub.arcgis.com/pages/open-data-downloads#halifax_transit).
  **Contains information licenced under the Open Government Licence—Halifax**
  ([licence](https://data-hrm.hub.arcgis.com/pages/open-data-licence) :
  mondiale, gratuite, perpétuelle). Les données sont fournies « telles
  quelles », sans garantie de la municipalité.
- Halifax Transit est ou peut être un nom et une marque de la municipalité régionale
  d’Halifax ; cette intégration est non officielle, ni affiliée à Halifax
  Transit ou à la municipalité, ni approuvée par elles.
- Horaires, directions et descriptions des arrêts :
  [Transitous](https://transitous.org/sources/), un service communautaire
  gratuit, à partir des données de Halifax Transit.
- Code de l’intégration : licence Apache 2.0.
