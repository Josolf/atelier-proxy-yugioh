import React from "react";
import { Dialog } from "../components";

export function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
        <Dialog
          title="Une impression à la bonne taille"
          onClose={onClose}
        >
          <div className="dialog-content help-content">
            <ol>
              <li>
                Choisissez du papier <strong>A4, orientation portrait</strong>.
              </li>
              <li>
                Réglez l’échelle sur <strong>100 % / Taille réelle</strong>.
                Désactivez « Ajuster » et les en-têtes/pieds de page du
                navigateur.
              </li>
              <li>
                Imprimez une première planche. La réglette du bas doit mesurer{" "}
                <strong>exactement 50 mm</strong>.
              </li>
              <li>
                Découpez les cartes en suivant leurs bords ou les repères.
                Chaque carte mesure <strong>59 × 86 mm</strong>.
              </li>
            </ol>
            <p>
              Le ZIP contient le PDF complet, les mêmes pages séparées et une
              sauvegarde du deck. Imprimez soit le PDF complet, soit les pages
              individuelles.
            </p>
            <p>
              Le choix de destination utilise « Enregistrer sous » quand le
              navigateur le permet. Sinon, activez « Toujours demander où
              enregistrer les fichiers » dans ses paramètres.
            </p>
            <p>
              Les cadres et les polices sont composés localement. Les modes 600
              et 1 200 ppp affinent les textes ; ils n’ajoutent pas de détails
              aux illustrations de l’API. Pour une illustration plus nette,
              importez une image haute définition.
            </p>
            <p>
              Avec les dos activés, le PDF alterne recto puis verso pour chaque
              feuille, y compris la dernière feuille incomplète. Chaque PDF
              individuel contient les deux faces. Sélectionnez le même
              retournement dans l’application et le pilote (bords longs
              conseillé). Les positions sont retournées, pas l’image en miroir.
              Le fond perdu reste extérieur aux 59 × 86 mm. Contrôlez
              l’alignement par transparence sur une feuille d’essai : le
              logiciel ne peut pas supprimer les écarts mécaniques de
              l’imprimante.
            </p>
            <p>
              L’export haute définition reste un PDF RVB, sans conversion CMJN
              ni certification PDF/X. Demandez à l’imprimeur ses exigences de
              couleur, de fond perdu et de mise en page.
            </p>
            <p>
              Verso décalé ? Avec les dos activés, téléchargez la feuille de
              calibration, imprimez-la en recto-verso, puis lisez par
              transparence la position de la croix du recto sur la graduation
              du verso : ajoutez ces valeurs au « Décalage du verso ».
            </p>
            <p>
              Une feuille ratée ? Indiquez son numéro dans « Planches à
              imprimer » (par exemple 2 ou 1-3, 5) pour ne réimprimer qu’elle.
            </p>
            <p className="fine">
              Données : YGOPRODeck. Moteur : lauqerm / YGO Carder. Modèles :
              Grezar, 9558able, SlackerMagician et icycatelf. L’application est
              indépendante de Konami. Les cartes sont identifiées comme proxies
              de test.
            </p>
          </div>
          <footer>
            <button className="button primary" onClick={onClose}>
              Compris
            </button>
          </footer>
        </Dialog>
  );
}
