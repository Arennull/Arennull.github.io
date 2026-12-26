import type { Speaker } from '../../content/story';

/** Faces for the dialogue box. Decorative: the name is written next to them. */
export const PORTRAITS: Record<Speaker, string> = {
  ember: String.raw`
   (
  ) )
 ( o.o)
  \_-_/
  /___\ `,
  oswin: String.raw`
   ____
  /    \
 | -  - |
 (  __  )
  \VVVV/ `,
  ilse: String.raw`
   .--.
  /====\
 ( ==== )
  \  - /
  /'--'\ `,
  dorn: String.raw`
  _.--._
 [______]
 | o  o |
 (wWWWWw)
  \WWWW/ `,
  seven: String.raw`
 .======.
 |[_][_]|
 |  __  |
 |_|==|_|
  /____\ `,
  bruna: String.raw`
  _,~~,_
 (/~  ~\)
 | o  o |
  \ -- /
  /|==|\ `,
  voice: String.raw`
 \\    //
  \\__//
 <{*}{*}>
  \VVVV/
   \~~/  `,
  ignar: String.raw`
  ,/|   |\,
   \_\_/_/
   ( o.o )
    > * <
    ~~~~~ `,
};
