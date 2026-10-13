const textKeys = [
  "name",
  "desc",
  "monster_desc",
  "pend_desc",
  "language",
  "textSource",
  "textSourceUrl",
  "textUpdatedAt",
  "translationNotice",
  "translationError",
];
export const textSnapshot = (card) =>
  Object.fromEntries(textKeys.map((k) => [k, card[k]]));
export const hasOfficialFrench = (card) =>
  card.language === "fr" &&
  !card.translationNotice &&
  ["Konami FR", "YGOPRODeck FR"].includes(card.textSource);
export const canChooseLanguage = (card) =>
  !hasOfficialFrench(card) && !!card.englishText;
export function chooseLanguage(card, choice) {
  if (!["en", "fr"].includes(choice)) throw Error("Langue invalide.");
  const frenchText =
    card.language === "fr" && !card.translationError
      ? textSnapshot(card)
      : card.frenchText;
  if (choice === "fr") {
    if (!frenchText)
      throw Error(
        `Traduction française indisponible pour ${card.name}. Choisissez l’anglais original.`,
      );
    return { ...card, ...frenchText, frenchText, languageChoice: "fr" };
  }
  if (!card.englishText?.desc)
    throw Error(
      `Texte anglais original indisponible pour ${card.name}. Rechargez les textes du deck.`,
    );
  return {
    ...card,
    ...card.englishText,
    frenchText,
    language: "en",
    languageChoice: "en",
    translationError: undefined,
    translationNotice: undefined,
    textSource: "YGOPRODeck EN",
  };
}
export function languageBadge(card) {
  if(card.textSource==='Yugipedia FR')return {label:'FR · Y',title:'Texte français publié sur Yugipedia · source collaborative, pas une traduction générée par l’application'};
  if (card.language === "en" && card.languageChoice === "en")
    return {
      label: "EN",
      title:
        "Texte original anglais · source anglaise sélectionnée",
    };
  if (card.translationNotice || card.textSource === "Team13fr / IgnisMulti")
    return {
      label: "FR*",
      title:
        "Traduction française provisoire ou communautaire · non officielle",
    };
  return null;
}
export function chooseTextSource(card,source,choice=source.key) {
  if(!source?.name||!source.desc||!['fr','en'].includes(source.language))throw Error('Source de texte incomplète.');
  return {...card,...textSnapshot(source),textChoice:choice,languageChoice:source.language,
    ...(source.language==='fr'?{frenchText:textSnapshot(source)}:card.language==='fr'?{frenchText:textSnapshot(card)}:{})};
}
