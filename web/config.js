// What differs between places. tools/make_site.py writes another one for the published site.

/** Whether libraries are searched for and fetched from Arduino's download server */
export const LIBRARY_LIST = true;

/** Where the page asks for the token when somebody signs in to GitHub: tools/signin.py. null: nobody can */
export const SIGN_IN = '/signin';

/** The large files that are sent compressed: { [path]: { file, packed, hash, size } }; packed: to be unpacked here. null: as they are */
export const ASSETS = null;

/** The number of this release. null: the first in releases.json */
export const RELEASE = null;

/** From this folder to where the page and its earlier releases are. null: there are none here */
export const SITE = null;

/** The commit that it has been made from, when it is no release but the trial of the next one, in next/. null: it is none */
export const TRIAL = null;
