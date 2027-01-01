const paths = {
  home: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
  // A spray bottle
  clean: 'M9 9h6v2l2 3v6a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-6l2-3zM10 9V5h5l2 2M10 5H7M4 4v0M4 7v0',
  trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5',
  shop: 'M4 9h16l-2 11H6zM8.5 9l3-5M15.5 9l-3-5M9.5 13v3M14.5 13v3',
  // A balloon
  party: 'M12 15c-3.5 0-5.5-3-5.5-6.200a5.5 5.5 0 0 1 11 0c0 3.2-2 6.2-5.5 6.200zM12 15l-1.2 2h2.400zM12 17c0 2-2 2-2 4',
  money: 'M3 7h18v10H3zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M6.5 12v0M17.5 12v0',
  camera: 'M4 8h4l1.5-2.500h5L16 8h4v11H4zM12 16.500a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.400z',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5 10 17.5 19 7',
  cross: 'M6 6l12 12M18 6 6 18',
  more: 'M9 5l7 7-7 7',
}

export type IconName = keyof typeof paths

export const Icon = ({ name }: { name: IconName }) => (
  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>
)
