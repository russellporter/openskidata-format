import * as GeoJSON from 'geojson'
import distance from '@turf/distance'
import { ElevationData, getElevationData } from './ElevationProfile.js'
import { FeatureType } from './FeatureType.js'
import { Place } from './Place.js'
import { SkiAreaSummaryFeature } from './SkiArea.js'
import { Source } from './Source.js'
import { LiftStationPosition, LiftStationSpotFeature } from './Spot.js'
import { Status } from './Status.js'
import { exhaustiveMatchingGuard } from './util/exhaustiveMatchingGuard.js'
import { ViewportHint } from './ViewportHint.js'

export type LiftFeature = GeoJSON.Feature<LiftGeometry, LiftProperties>

export type LiftGeometry = GeoJSON.LineString | GeoJSON.MultiLineString

/**
 * Access restriction for a lift feature.
 * - 'private': The lift has restricted access (derived from OSM access=private tag)
 * - null: No access restriction or access information not available
 */
export type Access = 'private' | null

/**
 * A feature representing a ski lift.
 *
 * Lifts are derived from OpenStreetMap aerialway/railway features that are commonly used for winter sports.
 *
 * Note:
 * - Railways (except funiculars) are included only if they are part of a site=piste relation.
 * - Railway parts are not merged together so a single railway line may be represented as multiple features.
 * - Some lifts included in the dataset may be for other purposes (amusement parks, etc).
 *
 * Properties:
 * @property {FeatureType.Lift} type - The feature type, which is always 'Lift'.
 * @property {string} id - Unique identifier for the lift. The ID is just a hash of the feature, so will change if the feature changes in any way.
 * @property {LiftType} liftType - Type of lift (e.g. chair_lift, gondola). Derived from OpenStreetMap aerialway/railway tags.
 * @property {Status} status - Operational status of the lift. Derived from OpenStreetMap lifecycle tags.
 * @property {Access} access - Access restriction for the lift. Set to "private" when derived from OpenStreetMap access=private tag, otherwise null.
 * @property {string | null} name - Name of the lift. Derived from the OpenStreetMap name tag.
 * @property {string | null} ref - Reference code/number for the lift. Derived from the OpenStreetMap ref tag.
 * @property {string | null} refFRCAIRN - French CAIRN reference identifier. Derived from the OpenStreetMap ref:FR:CAIRN tag.
 * @property {string | null} description - Description of the lift. Derived from the OpenStreetMap description tag.
 * @property {boolean | null} oneway - Whether the lift allows riding only in one direction. Derived from the OpenStreetMap oneway tag.
 * @property {number | null} occupancy - Number of people each carrier can transport. Derived from the OpenStreetMap aerialway:occupancy tag.
 * @property {number | null} capacity - Transport capacity in persons/hour. Derived from the OpenStreetMap aerialway:capacity tag.
 * @property {number | null} duration - Duration of lift ride in seconds. Derived from the OpenStreetMap aerialway:duration tag.
 * @property {boolean | null} detachable - Whether the lift has detachable grips. Derived from the OpenStreetMap aerialway:detachable tag.
 * @property {boolean | null} bubble - Whether the lift has bubbles/covers to protect from weather. Derived from the OpenStreetMap aerialway:bubble tag.
 * @property {boolean | null} heating - Whether the lift has heated carriers/seats. Derived from the OpenStreetMap aerialway:heating tag.
 * @property {boolean | null} tunnel - Whether the lift passes through a tunnel, derived from the OpenStreetMap "tunnel" tag. True for any tunnel value (e.g. "yes", "avalanche_protector", "building_passage"), null if untagged.
 * @property {string | null} operator - Company or organization running the lift. Derived from the OpenStreetMap operator tag.
 * @property {string | null} colour - Colour of the lift, such as its cabins. The OpenStreetMap colour tag as mapped: a CSS colour name or hex code, not validated.
 * @property {string | null} startDate - When the lift opened. The OpenStreetMap start_date tag as mapped, e.g. "1998", "2004-12", "~1970" or "C19".
 * @property {LiftStationSpotFeature[]} stations - Lift station spot features associated with this lift.
 * @property {SkiAreaSummaryFeature[]} skiAreas - Ski areas this lift is a part of.
 * @property {Source[]} sources - Data sources for the feature.
 * @property {string[]} websites - Websites associated with this lift. Derived from the OpenStreetMap website tag.
 * @property {string | null} wikidataID - Wikidata identifier. Derived from the OpenStreetMap wikidata tag.
 * @property {Place[]} places - Geographic places this lift is within (e.g., city, region, country). Derived from reverse geocoding.
 */
export type LiftProperties = {
  type: FeatureType.Lift
  id: string
  liftType: LiftType
  status: Status
  access: Access
  name: string | null
  ref: string | null
  refFRCAIRN: string | null
  description: string | null
  oneway: boolean | null
  occupancy: number | null
  capacity: number | null
  duration: number | null
  detachable: boolean | null
  bubble: boolean | null
  heating: boolean | null
  tunnel: boolean | null
  operator: string | null
  colour: string | null
  startDate: string | null
  stations: LiftStationSpotFeature[]
  skiAreas: SkiAreaSummaryFeature[]
  sources: Source[]
  websites: string[]
  wikidataID: string | null
  places: Place[]
  viewportHint: ViewportHint
}

export enum LiftType {
  CableCar = 'cable_car',
  Gondola = 'gondola',
  ChairLift = 'chair_lift',
  MixedLift = 'mixed_lift',
  DragLift = 'drag_lift',
  TBar = 't-bar',
  JBar = 'j-bar',
  Platter = 'platter',
  RopeTow = 'rope_tow',
  MagicCarpet = 'magic_carpet',
  Funicular = 'funicular',
  Railway = 'railway',
}

export type LiftElevationData = ElevationData & {
  speedInMetersPerSecond: number | null
  verticalSpeedInMetersPerSecond: number | null
}

export function getLiftElevationData(
  feature: LiftFeature,
): LiftElevationData | null {
  const geometry = feature.geometry
  if (
    !geometry ||
    geometry.type !== 'LineString' ||
    geometry.coordinates[0].length < 3
  ) {
    return null
  }

  const elevationData = getElevationData(geometry)
  const durationInSeconds = feature.properties.duration
  const terminalDistances = getTerminalStationDistances(feature)
  const inclinedLength =
    terminalDistances?.inclinedLengthInMeters ??
    elevationData.inclinedLengthInMeters
  const verticalLength =
    terminalDistances?.verticalInMeters ?? elevationData.verticalInMeters

  return {
    ...elevationData,
    speedInMetersPerSecond: durationInSeconds
      ? inclinedLength / durationInSeconds
      : null,
    verticalSpeedInMetersPerSecond: durationInSeconds
      ? verticalLength / durationInSeconds
      : null,
  }
}

function getTerminalStationDistances(
  feature: LiftFeature,
): { inclinedLengthInMeters: number; verticalInMeters: number } | null {
  const stations = feature.properties.stations
  const topStation = stations.find(
    (s) => s.properties.position === LiftStationPosition.Top,
  )
  const bottomStation = stations.find(
    (s) => s.properties.position === LiftStationPosition.Bottom,
  )

  if (!topStation || !bottomStation) {
    return null
  }

  const topCoords = topStation.geometry.coordinates
  const bottomCoords = bottomStation.geometry.coordinates

  if (topCoords.length < 3 || bottomCoords.length < 3) {
    return null
  }

  const horizontalDistanceInMeters = distance(
    topStation.geometry,
    bottomStation.geometry,
    { units: 'meters' },
  )
  const verticalInMeters = Math.abs(topCoords[2] - bottomCoords[2])
  const inclinedLengthInMeters = Math.sqrt(
    Math.pow(horizontalDistanceInMeters, 2) + Math.pow(verticalInMeters, 2),
  )

  return { inclinedLengthInMeters, verticalInMeters }
}

export function getFormattedLiftType(liftType: LiftType): string {
  switch (liftType) {
    case LiftType.CableCar:
      return 'Cable Car'
    case LiftType.Gondola:
      return 'Gondola'
    case LiftType.ChairLift:
      return 'Chairlift'
    case LiftType.MixedLift:
      return 'Hybrid'
    case LiftType.DragLift:
      return 'Drag lift'
    case LiftType.TBar:
      return 'T-bar'
    case LiftType.JBar:
      return 'J-bar'
    case LiftType.Platter:
      return 'Platter'
    case LiftType.RopeTow:
      return 'Ropetow'
    case LiftType.MagicCarpet:
      return 'Magic Carpet'
    case LiftType.Funicular:
      return 'Funicular'
    case LiftType.Railway:
      return 'Railway'
    default:
      return exhaustiveMatchingGuard(liftType)
  }
}

export function getLiftColor(status: Status): string {
  const brightRedColor = 'hsl(0, 82%, 42%)'
  const dimRedColor = 'hsl(0, 53%, 42%)'

  switch (status) {
    case Status.Disused:
    case Status.Abandoned:
      return dimRedColor
    case Status.Proposed:
    case Status.Planned:
    case Status.Construction:
    case Status.Operating:
      return brightRedColor
    default:
      return exhaustiveMatchingGuard(status)
  }
}
