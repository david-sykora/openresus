import { TEXT_LOCALES } from "@openresus/protocol";
import type { DeviceInstanceId, SessionId, TextLocale } from "@openresus/protocol";

/** The language of an instructor the presence does not know: English, the primary language. */
const DEFAULT_LOCALE: TextLocale = "en";

interface SessionClients {
  /** Sockets of each device instance that is connected. */
  readonly devices: Map<DeviceInstanceId, Set<string>>;
  /** The connected instructor sockets with the language each sees the scenario in (SL-06). */
  readonly instructors: Map<string, TextLocale>;
}

/**
 * Who is connected to which session, held in memory by the gateway (a socket
 * only exists in this process). A device instance may briefly have two sockets
 * (a reload whose old connection has not timed out yet); it counts once and is
 * connected as long as one of them is.
 */
export class SessionPresence {
  private readonly sessions = new Map<SessionId, SessionClients>();

  /**
   * Records a device socket.
   *
   * @param sessionId - The session.
   * @param instanceId - The device instance.
   * @param socketId - The socket.
   */
  addDevice(sessionId: SessionId, instanceId: DeviceInstanceId, socketId: string): void {
    const clients = this.clientsOf(sessionId);
    const sockets = clients.devices.get(instanceId) ?? new Set<string>();
    sockets.add(socketId);
    clients.devices.set(instanceId, sockets);
  }

  /**
   * Forgets a device socket.
   *
   * @param sessionId - The session.
   * @param instanceId - The device instance.
   * @param socketId - The socket.
   * @returns `true` when the instance has no connected socket left.
   */
  removeDevice(sessionId: SessionId, instanceId: DeviceInstanceId, socketId: string): boolean {
    const devices = this.sessions.get(sessionId)?.devices;
    const sockets = devices?.get(instanceId);
    sockets?.delete(socketId);
    if (sockets === undefined || sockets.size > 0) {
      return false;
    }
    devices?.delete(instanceId);
    return true;
  }

  /**
   * @param sessionId - The session.
   * @param instanceId - The device instance.
   * @returns Whether the instance has a connected socket.
   */
  isDeviceConnected(sessionId: SessionId, instanceId: DeviceInstanceId): boolean {
    return this.sessions.get(sessionId)?.devices.has(instanceId) ?? false;
  }

  /**
   * Whether one more device may join (SE-11). An instance that is already
   * connected does not count twice.
   *
   * @param sessionId - The session.
   * @param instanceId - The device instance that wants to join.
   * @param maxDevices - Most connected device instances.
   * @returns `true` when the join is within the limit.
   */
  canAddDevice(sessionId: SessionId, instanceId: DeviceInstanceId, maxDevices: number): boolean {
    const devices = this.sessions.get(sessionId)?.devices;
    return devices?.has(instanceId) === true || (devices?.size ?? 0) < maxDevices;
  }

  /**
   * Records an instructor socket with the language it sees the scenario in.
   *
   * @param sessionId - The session.
   * @param socketId - The socket.
   * @param locale - The language of the instructor.
   */
  addInstructor(sessionId: SessionId, socketId: string, locale: TextLocale): void {
    this.clientsOf(sessionId).instructors.set(socketId, locale);
  }

  /**
   * Changes the language of a connected instructor socket (SL-06). Does nothing for a socket that
   * is not recorded.
   *
   * @param sessionId - The session.
   * @param socketId - The socket.
   * @param locale - The new language.
   */
  setInstructorLocale(sessionId: SessionId, socketId: string, locale: TextLocale): void {
    const instructors = this.sessions.get(sessionId)?.instructors;
    if (instructors?.has(socketId) === true) {
      instructors.set(socketId, locale);
    }
  }

  /**
   * @param sessionId - The session.
   * @param socketId - The socket.
   * @returns The language of a connected instructor socket; English for a socket that is not recorded.
   */
  instructorLocale(sessionId: SessionId, socketId: string): TextLocale {
    return this.sessions.get(sessionId)?.instructors.get(socketId) ?? DEFAULT_LOCALE;
  }

  /**
   * @param sessionId - The session.
   * @returns The languages at least one connected instructor uses, in the order of `TEXT_LOCALES`;
   *   a language nobody uses is not in it.
   */
  instructorLocales(sessionId: SessionId): readonly TextLocale[] {
    const used = new Set(this.sessions.get(sessionId)?.instructors.values());
    return TEXT_LOCALES.filter((locale) => used.has(locale));
  }

  /**
   * Forgets an instructor socket.
   *
   * @param sessionId - The session.
   * @param socketId - The socket.
   */
  removeInstructor(sessionId: SessionId, socketId: string): void {
    this.sessions.get(sessionId)?.instructors.delete(socketId);
  }

  /**
   * Whether one more instructor connection may join (SE-11).
   *
   * @param sessionId - The session.
   * @param maxInstructors - Most connected instructor sockets.
   * @returns `true` when the join is within the limit.
   */
  canAddInstructor(sessionId: SessionId, maxInstructors: number): boolean {
    return (this.sessions.get(sessionId)?.instructors.size ?? 0) < maxInstructors;
  }

  /**
   * Forgets everything about a session.
   *
   * @param sessionId - The session.
   */
  clear(sessionId: SessionId): void {
    this.sessions.delete(sessionId);
  }

  private clientsOf(sessionId: SessionId): SessionClients {
    const known = this.sessions.get(sessionId);
    if (known !== undefined) {
      return known;
    }
    const created: SessionClients = { devices: new Map(), instructors: new Map() };
    this.sessions.set(sessionId, created);
    return created;
  }
}
