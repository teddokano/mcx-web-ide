// The sketch as a gist: a page of its own on GitHub, with a short address, that can be changed afterwards.
// A gist has no folders, and the settings go along in sketch.yaml, as in a folder. notes/GITHUB.md
import { SIGN_IN } from './config.js';
import { readsFromGist } from './github.js';
import { list, say, together } from './lang.js';
import { withPlaces } from './project.js';
import { home } from './release.js';
import { ask, canSignIn, signIn, signOut, signedIn } from './signin.js';

const $ = (id) => document.getElementById(id);

export class PublishDialog {
  #program;
  #projectOf;
  #changed;
  #going = null; // the AbortController of a signing in
  #ready = false;

  /**
   * @param {{ program: () => object, projectOf: (program: object) => string | null, changed: (known: { id: string, gist: object | null }) => void }} page
   * projectOf: the text of its sketch.yaml; changed: when it is known as which gist it has been published
   */
  constructor({ program, projectOf, changed }) {
    this.#program = program;
    this.#projectOf = projectOf;
    this.#changed = changed;
    if (!SIGN_IN) { $('publish').remove(); return; }
    $('publish').onclick = () => this.open();
    $('publish-dialog').onclose = () => this.#going?.abort();
    $('publish-in').onclick = () => this.#signIn();
    $('publish-out').onclick = () => { signOut(); this.#show(); };
    $('publish-go').onclick = () => this.#publish();
    $('publish-copy').onclick = async () => {
      await navigator.clipboard.writeText($('publish-link').value).then(() => this.#tell(say('note.linkCopied')), (error) => this.#fail(error));
    };
    $('publish-link').onfocus = () => $('publish-link').select();
  }

  async open() {
    $('menu').hidePopover();
    this.#tell('');
    this.#ready = true;
    this.#show();
    $('publish-dialog').showModal();
    this.#ready = await canSignIn();
    this.#show();
  }

  #tell(text) { $('publish-status').textContent = text; $('publish-status').classList.remove('wrong'); }
  #fail(error) { this.#tell(error.message); $('publish-status').classList.add('wrong'); }

  /** The gist that it is, when it belongs to the one who is signed in */
  #own() {
    const { gist } = this.#program();
    return gist && gist.owner === signedIn()?.login ? gist : null;
  }

  #show() {
    const program = this.#program();
    const who = signedIn();
    const own = this.#own();
    const inFolders = Object.keys(program.files).filter((f) => f.includes('/'));
    const without = program.libraries.filter((l) => l.dir && !l.github).map((l) => l.name);
    if (!this.#ready) this.#tell(say('publish.notHere'));
    $('publish-in').hidden = !!who || !this.#ready;
    $('publish-about').hidden = !!who;
    $('publish-who').hidden = $('publish-what').hidden = !who;
    if (who) $('publish-who').querySelector('span').textContent = say('publish.who', { login: who.login });
    $('publish-files').textContent = together(
      say('publish.files', { files: list([...Object.keys(program.files), 'sketch.yaml']) }),
      without.length ? say('note.linkWithout', { names: list(without) }) : '',
    );
    $('publish-folders').textContent = inFolders.length ? say('publish.folders', { files: list(inFolders) }) : '';
    $('publish-how').hidden = !!own;
    $('publish-go').textContent = say(own ? 'publish.update' : 'publish.publish');
    $('publish-go').disabled = inFolders.length > 0;
    $('publish-done').hidden = !own;
    if (own) {
      $('publish-link').value = `${home()}#gist=${own.id}`;
      $('publish-see').href = `https://gist.github.com/${own.owner}/${own.id}`;
    }
  }

  async #signIn() {
    this.#going?.abort();
    const going = this.#going = new AbortController();
    this.#tell(say('publish.signingIn'));
    try {
      await signIn(going.signal);
      this.#tell('');
      this.#show();
    } catch (error) {
      if (this.#going === going) this.#fail(error);
    }
  }

  async #publish() {
    const program = this.#program();
    const own = this.#own();
    $('publish-go').disabled = true;
    this.#tell(say(own ? 'publish.updating' : 'publish.publishing'));
    try {
      const project = this.#projectOf({ ...program, libraries: program.libraries.filter((l) => !l.dir) });
      const files = {
        ...program.files,
        [program.projectFile]: withPlaces(project, program.libraries.filter((l) => l.github).map((l) => l.github)),
      };
      // GitHub does not take an empty one
      const body = { description: program.title, files: Object.fromEntries(Object.entries(files).map(([f, text]) => [f, { content: text.trim() ? text : '\n' }])) };
      let made;
      if (own) {
        const there = await ask(`/gists/${own.id}`);
        // Those that the sketch does not have any more. Others, which this page does not read, stay
        for (const f of Object.keys(there.files)) if (!(f in files) && readsFromGist(f)) body.files[f] = null;
        made = await ask(`/gists/${own.id}`, { method: 'PATCH', body });
      } else {
        made = await ask('/gists', { method: 'POST', body: { ...body, public: $('publish-dialog').querySelector('[name=publish-how]:checked').value === 'public' } });
      }
      this.#changed({ id: program.id, gist: { id: made.id, owner: made.owner.login } });
      const here = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
      this.#tell(together(say(own ? 'publish.updated' : 'publish.published'), here ? say('publish.here') : ''));
    } catch (error) {
      if (own && error.status === 404) { // gone on GitHub: the next one is a new one
        this.#changed({ id: program.id, gist: null });
        error = new Error(say('publish.gone'));
      } else if (error.status === 403) error = new Error(say('publish.notAllowed'));
      this.#fail(error);
    }
    this.#show();
  }
}
