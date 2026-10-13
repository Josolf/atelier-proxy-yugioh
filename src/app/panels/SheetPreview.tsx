import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CARD_BACK_URL, cutMarks, CARD_CORNER_RADIUS_MM, trimCornerHints, stripCutLines, bleedRect } from "../../domain.mjs";






import { BorderBleed } from "../BorderBleed";



export function SheetPreview({ page, pageCount, setPage, settings, previewPlan, latestPicture }: any) {
  return (
            <div className="pages-preview">
              <div className="page-navigation">
                <span>
                  Page {page + 1} sur {pageCount}
                  {settings.duplex && previewPlan
                    ? ` · Feuille ${previewPlan.sheet + 1} · ${previewPlan.side === "back" ? "Verso" : "Recto"}`
                    : ""}
                </span>
                <div>
                  <button
                    className="icon-button"
                    aria-label="Planche précédente"
                    disabled={!page}
                    onClick={() => setPage(page - 1)}
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label="Planche suivante"
                    disabled={page >= pageCount - 1}
                    onClick={() => setPage(page + 1)}
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              </div>
              <div className="paper">
                {settings.bleed > 0 && (
                  <svg
                    className="paper-bleed"
                    viewBox="0 0 210 297"
                    aria-hidden="true"
                  >
                    {previewPlan?.items.map(({ rect, entry }, i) =>
                      settings.bleedStyle === "edge" ? (
                        <BorderBleed
                          key={i}
                          rect={rect}
                          bleed={settings.bleed}
                          rotation={previewPlan.rotation}
                          id={`preview-bleed-${i}`}
                          url={
                            previewPlan.side === "back"
                              ? CARD_BACK_URL
                              : latestPicture(entry)?.result?.url
                          }
                        />
                      ) : (
                        <rect
                          key={i}
                          {...bleedRect(rect, settings.bleed)}
                          fill="#000"
                        />
                      ),
                    )}
                  </svg>
                )}
                <svg className="paper-images" viewBox="0 0 210 297">
                  {previewPlan?.items.map(({ entry, rect: r }, i) => {
                    const p = latestPicture(entry);
                    const url =
                      previewPlan.side === "back"
                        ? CARD_BACK_URL
                        : p?.result?.url;
                    return (
                      <g className="paper-card" key={`${entry.key}-${i}`}>
                        <defs>
                          <clipPath id={`trim-preview-${i}`}>
                            <rect {...r} rx={CARD_CORNER_RADIUS_MM} />
                          </clipPath>
                        </defs>
                        {url ? (
                          <image
                            {...r}
                            href={url}
                            role="img"
                            aria-label={
                              previewPlan.side === "back"
                                ? "Dos Yu-Gi-Oh! TCG"
                                : entry.card.name
                            }
                            preserveAspectRatio="none"
                            transform={
                              previewPlan.rotation
                                ? `rotate(180 ${r.x + r.width / 2} ${r.y + r.height / 2})`
                                : undefined
                            }
                            clipPath={
                              settings.bleed
                                ? undefined
                                : `url(#trim-preview-${i})`
                            }
                          />
                        ) : (
                          <rect
                            {...r}
                            rx={CARD_CORNER_RADIUS_MM}
                            fill="#eef3f8"
                          />
                        )}
                      </g>
                    );
                  })}
                </svg>
                {settings.marks && (
                  <svg
                    className="paper-cut-marks"
                    viewBox="0 0 210 297"
                    aria-hidden="true"
                  >
                    {previewPlan?.items
                      .flatMap(({ rect }) => cutMarks(rect, settings.bleed))
                      .map(([x1, y1, x2, y2], i) => (
                        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />
                      ))}
                  </svg>
                )}
                {settings.stripLines && (
                  <svg
                    className="paper-cut-marks paper-strip-lines"
                    viewBox="0 0 210 297"
                    aria-hidden="true"
                    style={{ strokeWidth: 0.15 }}
                  >
                    {stripCutLines(previewPlan, settings).map(
                      ([x1, y1, x2, y2], i) => (
                        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />
                      ),
                    )}
                  </svg>
                )}
                {settings.trimHints && (
                  <svg
                    className="paper-cut-marks trim-hints"
                    viewBox="0 0 210 297"
                    aria-hidden="true"
                    style={{ stroke: "#a6a6a6", strokeWidth: 0.08 }}
                  >
                    {previewPlan?.items
                      .flatMap(({ rect }) => trimCornerHints(rect))
                      .map(([x1, y1, x2, y2], i) => (
                        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />
                      ))}
                  </svg>
                )}
                <span className="paper-footer">
                  Atelier Proxy · Test personnel · {page + 1}/{pageCount}
                </span>
                <div className="paper-ruler">50 mm</div>
              </div>
              <p className="fine center">
                L’aperçu s’adapte à l’écran. Les cartes du PDF mesurent toujours
                59 × 86 mm après découpe. Le fond perdu se trouve à l’extérieur
                de ce format : ne découpez pas sur son bord extérieur.
              </p>
            </div>
  );
}
