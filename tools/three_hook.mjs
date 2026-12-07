// three_hook.mjs — lets Node import the game's ES modules: maps the bare 'three' specifier to the vendored build
// (the browser does this with index.html's importmap). Use: node --import ./tools/three_hook.mjs <script>
import { register } from 'node:module';
register(new URL('./three_resolve.mjs', import.meta.url));
