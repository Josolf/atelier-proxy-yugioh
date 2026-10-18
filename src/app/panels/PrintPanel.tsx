import React, { useEffect, useState } from "react";
import { Printer, Download, SlidersHorizontal, Scissors } from "lucide-react";
import { normalizePrintSettings } from "../../domain.mjs";

import { selectedEntries, printableEntries } from "../../export-selection.mjs";

import { OptionHelp } from "../components";

import type { Settings } from "../types";

export function PrintPanel({ onCutFiles, onCalibration, sheetRange, setSheetRange, sheetTotal, sheetRangeError, settings, setSettings, busy, setPage, entries, exportSelections, deckId, editExportSelection, readyCount, canExport, print, exportZip, printUrl, setDialog }: any) {
  // The marking is applied on blur: every keystroke would recompose all cards.
  const [markDraft, setMarkDraft] = useState(settings.mark);
  useEffect(() => setMarkDraft(settings.mark), [settings.mark]);
  return (
        <aside className="print-panel">
          <div className="panel-heading">
            <h2>Prêt à imprimer</h2>
            <Printer size={19} />
          </div>
          <p className="print-format">A4 · 9 cartes · 59 × 86 mm <OptionHelp name="Format d’impression">Grille de 3 × 3 cartes sur A4 (210 × 297 mm). Le format final reste 59 × 86 mm, sans compter le fond perdu. Imprimez à 100 %, sans ajustement à la page.</OptionHelp></p>
          <div className="settings">
            <label>
              <span>Espacement entre les cartes <OptionHelp name="Espacement entre les cartes">Distance entre les formats finis. Le minimum est adapté au fond perdu pour éviter les chevauchements et garder les repères à l’extérieur.</OptionHelp></span>
              <select
                aria-label="Espacement entre les cartes"
                value={settings.gap}
                disabled={!!busy}
                onChange={(e) =>
                  setSettings({ ...settings, gap: Number(e.target.value) })
                }
              >
                {[2, 3, 4, 5, 6].map((n) => (
                  <option
                    key={n}
                    value={n}
                    disabled={n < 2 * settings.bleed + 1}
                  >
                    {n} mm{n === 3 ? " · conseillé" : ""}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Fond perdu par côté <OptionHelp name="Fond perdu par côté">Ajout extérieur uniquement : carte inchangée à 59 × 86 mm. Espacement minimal adapté pour garder les repères hors du fond perdu.</OptionHelp></span>
              <select
                aria-label="Fond perdu par côté"
                value={settings.bleed}
                disabled={!!busy}
                onChange={(e) =>
                  setSettings(
                    normalizePrintSettings({
                      ...settings,
                      bleed: Number(e.target.value),
                    }),
                  )
                }
              >
                <option value={0}>Désactivé</option>
                <option value={0.5}>0,5 mm · léger</option>
                <option value={1}>1 mm · conseillé</option>
              </select>
              
            </label>
            <label>
              <span>Aspect du fond perdu <OptionHelp name="Aspect du fond perdu">Prolonge les couleurs des bordures dans la marge de découpe, ou utilise du noir uni. Ne modifie pas les dimensions de la carte.</OptionHelp></span>
              <select
                aria-label="Aspect du fond perdu"
                value={settings.bleedStyle}
                disabled={!!busy}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    bleedStyle: e.target.value as Settings["bleedStyle"],
                  })
                }
              >
                <option value="edge">
                  Prolongement des bordures · conseillé
                </option>
                <option value="black">Noir uni</option>
              </select>
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                aria-label="Micro-repères de centrage 59 × 86 mm"
                checked={settings.trimHints}
                disabled={!!busy}
                onChange={(e) =>
                  setSettings({ ...settings, trimHints: e.target.checked })
                }
              />
              <span>Micro-repères de centrage 59 × 86 mm <OptionHelp name="Micro-repères de centrage 59 × 86 mm">Les petits L gris indiquent les coins exacts du format final. Centrez la matrice dessus, pas sur le bord du fond perdu. Ils disparaissent dans les chutes des coins arrondis. L’aperçu utilise R1 (rayon 1 mm), à comparer à votre matrice. Avec fond perdu, les coins restent encrés pour la découpe.</OptionHelp></span>
            </label>
            
            <label>
              <span>Résolution de composition <OptionHelp name="Résolution de composition">À 1 200 ppp, le rendu est plus lent et les fichiers volumineux. Les textes sont recomposés ; la précision des images et du dos reste limitée à leur source. PDF RVB, pas un fichier CMJN / PDF/X certifié : vérifiez les exigences de l’imprimeur.</OptionHelp></span>
              <select
                aria-label="Résolution de composition"
                value={settings.dpi}
                disabled={!!busy}
                onChange={(e) =>
                  setSettings({ ...settings, dpi: Number(e.target.value) })
                }
              >
                <option value={350}>350 ppp · native</option>
                <option value={600}>600 ppp · texte plus fin</option>
                <option value={1200}>1 200 ppp · haute définition</option>
              </select>
              
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                aria-label="Ajouter les dos Yu-Gi-Oh! (recto-verso)"
                checked={settings.duplex}
                disabled={!!busy}
                onChange={(e) => {
                  setSettings({ ...settings, duplex: e.target.checked });
                  setPage(0);
                }}
              />
              <span>Ajouter les dos Yu-Gi-Oh! (recto-verso) <OptionHelp name="Ajouter les dos Yu-Gi-Oh! (recto-verso)">Ajoute les versos avec le même fond perdu. Papier compatible recto-verso requis. Laissez cette option désactivée pour coller un recto sur une ancienne carte.</OptionHelp></span>
            </label>
            {settings.duplex && (
              <label>
                <span>Retournement recto-verso <OptionHelp name="Retournement recto-verso">Réglez aussi l’imprimante sur les bords {settings.flip === "short" ? "courts" : "longs"}. Pages alternées recto / verso. Sur bords courts, les dos sont volontairement tournés de 180°. Testez une feuille par transparence avant la série.</OptionHelp></span>
                <select
                aria-label="Retournement recto-verso"
                  value={settings.flip}
                  disabled={!!busy}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      flip: e.target.value as Settings["flip"],
                    })
                  }
                >
                  <option value="long">Bords longs · conseillé</option>
                  <option value="short">Bords courts</option>
                </select>
              </label>
            )}
            {settings.duplex && (
              <div className="back-offset" role="group" aria-label="Décalage du verso">
                <span>Décalage du verso <OptionHelp name="Décalage du verso">Corrige une imprimante qui décale la face verso. Imprimez la feuille de calibration en recto-verso, regardez le verso par transparence et lisez la position de la croix du recto sur la graduation : ajoutez ces valeurs aux réglages actuels. Vers la droite et vers le bas = positif, vu côté verso.</OptionHelp></span>
                {(["backOffsetX", "backOffsetY"] as const).map((key) => (
                  <label key={key}>
                    <small>{key === "backOffsetX" ? "Horizontal" : "Vertical"}</small>
                    <input
                      type="number"
                      aria-label={key === "backOffsetX" ? "Décalage horizontal du verso (mm)" : "Décalage vertical du verso (mm)"}
                      min={-5}
                      max={5}
                      step={0.1}
                      value={settings[key]}
                      disabled={!!busy}
                      onChange={(e) => setSettings(normalizePrintSettings({ ...settings, [key]: Number(e.target.value) }))}
                    />
                    <small>mm</small>
                  </label>
                ))}
                <button className="text-button" disabled={!!busy} onClick={onCalibration}>
                  Télécharger la feuille de calibration
                </button>
              </div>
            )}
            <label className="checkbox">
              <input
                type="checkbox"
                aria-label="Repères de découpe"
                checked={settings.marks}
                disabled={!!busy}
                onChange={(e) =>
                  setSettings({ ...settings, marks: e.target.checked })
                }
              />
              <span>Repères de découpe <OptionHelp name="Repères de découpe">Ajoute des traits de coupe à l’extérieur du fond perdu, sans changer les dimensions finales des cartes.</OptionHelp></span>
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                aria-label="Lignes horizontales pour massicot"
                checked={settings.stripLines}
                disabled={!!busy}
                onChange={(e) =>
                  setSettings({ ...settings, stripLines: e.target.checked })
                }
              />
              <span>Lignes horizontales pour massicot <OptionHelp name="Lignes horizontales pour massicot">Coupez sur les traits pour obtenir des bandes de {86 + settings.gap} mm de haut, puis utilisez votre découpeuse à cartes. Les traits préservent le fond perdu. Vérifiez que cette hauteur convient à l’entrée de votre découpeuse.</OptionHelp></span>
            </label>
            <label>
              <span>Marquage des cartes <OptionHelp name="Marquage des cartes">Texte imprimé à l’emplacement du code d’édition, sous l’illustration. Laissez vide pour PROXY-FR ou PROXY-EN selon la langue de chaque carte. 16 caractères maximum.</OptionHelp></span>
              <input
                aria-label="Marquage des cartes"
                maxLength={16}
                placeholder="Automatique · PROXY-FR / PROXY-EN"
                value={markDraft}
                disabled={!!busy}
                onChange={(e) => setMarkDraft(e.target.value)}
                onBlur={() => setSettings(normalizePrintSettings({ ...settings, mark: markDraft }))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
              />
            </label>
          </div>
          <button className="button secondary export-button" disabled={!!busy||!entries.length} onClick={()=>editExportSelection()}>Choisir les cartes à exporter</button>
          <p className="export-caption" role="status">{printableEntries(selectedEntries(entries,exportSelections[deckId])).reduce((n,e)=>n+e.quantity,0)} exemplaires imprimables · {selectedEntries(entries,exportSelections[deckId]).reduce((n,e)=>n+e.quantity,0)} inclus dans les données partagées. Les cartes désactivées sont exclues des PDF.</p>
          <div className="export-status">
            {entries.length ? (
              <>
                <span
                  className={
                    readyCount === entries.length
                      ? "status-dot ready"
                      : "status-dot"
                  }
                />
                {readyCount === entries.length
                  ? "Toutes les cartes sont composées"
                  : `Composition : ${readyCount}/${entries.length} cartes`}
              </>
            ) : (
              <span>Ajoutez des cartes pour commencer.</span>
            )}
          </div>
          {sheetTotal > 1 && (
            <label className="sheet-range">
              <span>Planches à imprimer <OptionHelp name="Planches à imprimer">Pour réimprimer une feuille ratée : par exemple « 2 » ou « 1-3, 5 ». Laissez vide pour tout imprimer. S’applique à l’impression et au ZIP ; en recto-verso, chaque planche garde son verso.</OptionHelp></span>
              <input
                aria-label="Planches à imprimer"
                placeholder={`Toutes (1 à ${sheetTotal})`}
                value={sheetRange}
                disabled={!!busy}
                onChange={(e) => setSheetRange(e.target.value)}
              />
              {sheetRangeError && <small role="alert" className="error">{sheetRangeError}</small>}
            </label>
          )}
          <button
            className="button primary export-button"
            disabled={!canExport || !!sheetRangeError}
            onClick={print}
          >
            <Printer size={17} />
            Imprimer les planches
          </button>
          <button
            className="button secondary export-button"
            disabled={!!busy||!selectedEntries(entries,exportSelections[deckId]).length||!!sheetRangeError}
            onClick={exportZip}
          >
            <Download size={17} />
            Enregistrer le ZIP…
          </button>
          <button className="button secondary export-button" disabled={!!busy || !printableEntries(selectedEntries(entries, exportSelections[deckId])).length || !!sheetRangeError} onClick={onCutFiles}>
            <Scissors size={17} />
            Fichiers pour machine de découpe…
          </button>
          <p className="export-caption">
            Un PDF complet + les planches séparées.
            <br />
            Choix du dossier dans les navigateurs compatibles.
          </p>
          {printUrl && (
            <div className="print-fallback">
              <a href={printUrl} target="_blank" rel="noreferrer">
                Rouvrir la planche d’impression
              </a>
              <p>
                Les paramètres s’ouvrent dans Chrome/Edge, hors de l’aperçu
                intégré. Le lien reste disponible une heure.
              </p>
            </div>
          )}
          <div className="print-tip">
            <SlidersHorizontal size={17} />
            <div>
              <strong>Imprimez à 100 %</strong>
              <p>
                Choisissez « Taille réelle » et désactivez l’ajustement à la
                page.
              </p>
              <button className="text-button" onClick={() => setDialog("help")}>
                Voir le guide
              </button>
            </div>
          </div>
          <p className="personal-note">
            Proxies pour vos tests personnels.
            <br />
            Rendu{" "}
            <a
              href="https://github.com/lauqerm/ygocarder"
              target="_blank"
              rel="noreferrer"
            >
              YGO Carder
            </a>{" "}
            et ses créateurs de modèles.
          </p>
        </aside>
  );
}
