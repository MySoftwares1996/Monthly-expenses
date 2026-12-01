import { setMainParent, setSubParents, filterMains, filterSubs, mainParent, subParents, forget, renamed } from '../../src/categoryTree.js';
import { SOURCES } from '../../src/optionSources.js';

export async function run({ ck: rawCk, section }) {
  const ck = (cond, msg) => rawCk(msg, cond);
  section('Main categories and sub-categories under their parents');
  let db = { expenses: { spendCategories: ['Home', 'Travel'], mainCategories: ['Needs', 'Fun', 'Legacy'], subCategoryList: ['Oil', 'Taxi', 'Old sub'], txns: [] } };
  db = setMainParent(db, 'Needs', 'Home');
  db = setMainParent(db, 'Fun', 'Travel');
  db = setSubParents(db, 'Oil', 'Needs', 'Home');
  db = setSubParents(db, 'Taxi', 'Fun', 'Travel');
  ck(mainParent(db.expenses, 'needs') === 'Home', 'a main category remembers its category');
  ck(subParents(db.expenses, 'Oil').main === 'Needs' && subParents(db.expenses, 'Oil').category === 'Home', 'a sub-category remembers both');
  const mains = ['Needs', 'Fun', 'Legacy'].map((value) => ({ value }));
  ck(filterMains(db.expenses, mains, 'Home').map((o) => o.value).join() === 'Needs,Legacy', 'under Home: its own main category and the older ones with no parent');
  ck(filterMains(db.expenses, mains, '').length === 3, 'nothing chosen: all of them');
  const subs = ['Oil', 'Taxi', 'Old sub'].map((value) => ({ value }));
  ck(filterSubs(db.expenses, subs, { main: 'Needs', category: 'Home' }).map((o) => o.value).join() === 'Oil,Old sub', 'under Needs / Home: Oil and the older one');
  ck(filterSubs(db.expenses, subs, { category: 'Travel' }).map((o) => o.value).join() === 'Taxi,Old sub', 'by category alone');
  ck(filterSubs(db.expenses, subs, {}).length === 3, 'nothing chosen: all');
  const gone = SOURCES.mainCategory.remove(db, 'Needs').db;
  ck(mainParent(gone.expenses, 'Needs') === '' && subParents(gone.expenses, 'Oil').main === '', 'deleting a main category forgets its link, and its sub-categories keep their category');
  const catGone = SOURCES.spendCategory.remove(db, 'Home').db;
  ck(mainParent(catGone.expenses, 'Needs') === '', 'deleting a category frees its main categories');
  const ren = renamed(db.expenses, 'category', 'Home', 'House');
  ck(ren.main.Needs === 'House' && ren.sub.Oil.category === 'House', 'renaming a category follows through');
  ck(forget(db.expenses, 'sub', 'Oil').sub.Oil === undefined, 'a deleted sub-category is forgotten');
}
