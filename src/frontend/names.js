/** Problems use snake_case names; solutions in JavaScript and TypeScript use camelCase. */
export const nameIn = (language, name) => (language === 'python'
    ? name
    : name.replace(/_(.)/g, (_, letter) => letter.toUpperCase()))
