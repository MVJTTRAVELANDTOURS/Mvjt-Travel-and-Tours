/**
 * Shared live-network integration for the MVJT website and tracker.
 *
 * The integration posts bookings to the deployed MVJT sync endpoint and keeps
 * unsent records locally until the network becomes available again.
 */
(function () {
  'use strict';

  const API_URL = 'https://mvjt-pos-admin-portal-g7ykt2gwa-mvjt-travel-and-tours.vercel.app/api/mvjt-sync';
  const TRACKER_URL = './MVJT_Business_Tracker_Installer/MVJT_Business_Tracker/MVJT-Tracker.html';
  const QUEUE_KEY = 'mvjt_pending_bookings';

  function readQueue() {
    try {
      return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
    } catch {
      return [];
    }
  }

  function writeQueue(queue) {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  }

  async function postBooking(booking) {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: booking.customerName || '',
        phone: booking.phone || '',
        service: booking.service || 'Travel Booking',
        destination: booking.destination || '',
        amount: Number(booking.amount || 0),
        payment: booking.payment || '',
        reference: booking.reference || '',
        source: booking.source || 'Modern Website',
        status: booking.status || 'Pending Verification'
      })
    });
    if (!response.ok) throw new Error('Booking sync returned HTTP ' + response.status);
    return response.json();
  }

  async function flushQueue() {
    const queue = readQueue();
    if (!queue.length) return;
    const remaining = [];
    for (const booking of queue) {
      try {
        await postBooking(booking);
      } catch {
        remaining.push(booking);
      }
    }
    writeQueue(remaining);
    updateStatus();
  }

  function extractBooking(form) {
    const fields = Array.from(form.querySelectorAll('input, select, textarea'));
    const values = {};
    fields.forEach((field) => {
      const key = (field.name || field.id || field.placeholder || '').toLowerCase();
      if (key) values[key] = field.value;
    });
    const find = (terms) => {
      const key = Object.keys(values).find((item) => terms.some((term) => item.includes(term)));
      return key ? values[key] : '';
    };
    return {
      customerName: find(['name', 'customer']),
      phone: find(['phone', 'mobile', 'contact']),
      service: find(['service', 'package']),
      destination: find(['destination', 'place', 'location']),
      amount: find(['amount', 'price', 'total', 'pax']),
      payment: find(['payment', 'pay']),
      reference: find(['reference', 'ref']),
      source: 'Modern Website'
    };
  }

  async function syncBooking(booking) {
    try {
      await postBooking(booking);
    } catch {
      const queue = readQueue();
      queue.push({ ...booking, queuedAt: new Date().toISOString() });
      writeQueue(queue);
    }
    updateStatus();
  }

  async function updateStatus() {
    const status = document.querySelector('[data-mvjt-network-status]');
    if (!status) return;
    const pending = readQueue().length;
    try {
      const response = await fetch(API_URL, { cache: 'no-store' });
      const data = await response.json();
      status.textContent = response.ok
        ? (pending ? 'Live + ' + pending + ' queued' : 'Live & connected')
        : 'Server unavailable';
      status.dataset.state = response.ok ? 'connected' : 'offline';
    } catch {
      status.textContent = pending ? 'Offline - ' + pending + ' queued' : 'Offline';
      status.dataset.state = 'offline';
    }
  }

  function injectControls() {
    if (document.querySelector('[data-mvjt-network-controls]')) return;
    const style = document.createElement('style');
    style.textContent = `
      [data-mvjt-network-controls]{position:fixed;right:16px;bottom:16px;z-index:2147483000;display:flex;flex-direction:column;align-items:flex-end;gap:8px;font-family:Arial,sans-serif}
      [data-mvjt-network-status]{background:#0f172a;color:#fff;border:1px solid rgba(255,255,255,.2);border-radius:999px;padding:8px 12px;font-size:12px;font-weight:700;box-shadow:0 6px 20px rgba(0,0,0,.22)}
      [data-mvjt-network-status][data-state="connected"]{background:#166534}
      [data-mvjt-network-status][data-state="offline"]{background:#b91c1c}
      [data-mvjt-network-controls] a{background:#c9a227;color:#0f172a;border-radius:999px;padding:12px 16px;text-decoration:none;font-size:14px;font-weight:800;box-shadow:0 6px 20px rgba(0,0,0,.22)}
    `;
    document.head.appendChild(style);

    const controls = document.createElement('div');
    controls.dataset.mvjtNetworkControls = '';
    const status = document.createElement('span');
    status.dataset.mvjtNetworkStatus = '';
    status.dataset.state = 'checking';
    status.textContent = 'Checking connection...';
    const tracker = document.createElement('a');
    tracker.href = TRACKER_URL;
    tracker.target = '_blank';
    tracker.rel = 'noopener';
    tracker.textContent = 'Open MVJT Business Tracker';
    controls.append(status, tracker);
    document.body.appendChild(controls);
  }

  window.MVJTNetwork = Object.freeze({
    apiUrl: API_URL,
    submitBooking: syncBooking,
    flushQueue: flushQueue,
    updateStatus: updateStatus
  });

  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    const booking = extractBooking(form);
    if (booking.customerName || booking.phone || booking.destination) {
      syncBooking(booking);
    }
  }, true);

  window.addEventListener('online', () => {
    flushQueue();
    updateStatus();
  });

  window.addEventListener('offline', updateStatus);
  window.addEventListener('DOMContentLoaded', () => {
    injectControls();
    updateStatus();
    flushQueue();
  });
  injectControls();
  updateStatus();
})();
