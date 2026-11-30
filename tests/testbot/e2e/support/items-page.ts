// Page objects for the login and items pages, shared by the items layout tests.
import { checkRequestPayload, expect } from "@skyramp/skyramp";
import type { Locator, Page } from "@playwright/test";

export const baseUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

export function credentials(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { username, password };
}

/** A tag unique to one test run, so the items a test adds can be told apart from everyone else's. */
export function uniqueTag(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export class LoginPage {
  readonly email: Locator;
  readonly password: Locator;
  readonly submit: Locator;

  constructor(readonly page: Page) {
    this.email = page.getByTestId("email-input");
    this.password = page.getByTestId("password-input");
    this.submit = page.getByTestId("login-submit");
  }

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/login`);
  }

  async signIn(username: string, password: string): Promise<void> {
    await this.email.fill(username);
    await this.password.fill(password);
    await this.submit.click();
  }
}

export interface ItemBox {
  text: string;
  left: number;
  top: number;
  right: number;
  width: number;
  height: number;
}

export interface ListLayout {
  columnCount: string;
  listLeft: number;
  listContentLeft: number;
  listWidth: number;
  viewportWidth: number;
  items: ItemBox[];
}

export class ItemsPage {
  readonly userStatus: Locator;
  readonly nameInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;
  readonly list: Locator;
  readonly items: Locator;

  constructor(readonly page: Page) {
    this.userStatus = page.getByTestId("user-status");
    this.nameInput = page.getByTestId("item-name-input");
    this.addButton = page.getByTestId("add-item-submit");
    this.error = page.getByTestId("item-error");
    this.list = page.getByTestId("items-list");
    this.items = this.list.getByTestId("item");
  }

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/items`);
  }

  /** The items whose text holds the tag, in DOM order. */
  itemsTagged(tag: string): Locator {
    return this.items.filter({ hasText: tag });
  }

  /** Adds an item through the New item form and checks the POST body the page sent. */
  async addItem(name: string): Promise<void> {
    await this.nameInput.fill(name);
    const responsePromise = this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await this.addButton.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);
  }

  /** The list's computed column-count and the box of each item, read in DOM order. */
  async readLayout(): Promise<ListLayout> {
    return this.list.evaluate((ul) => {
      const style = getComputedStyle(ul);
      const rect = ul.getBoundingClientRect();
      const items = Array.from(ul.querySelectorAll('[data-testid="item"]')).map((li) => {
        const r = li.getBoundingClientRect();
        return {
          text: (li.textContent || "").trim(),
          left: Math.round(r.left),
          top: Math.round(r.top),
          right: Math.round(r.right),
          width: r.width,
          height: r.height,
        };
      });
      return {
        columnCount: style.columnCount,
        listLeft: Math.round(rect.left),
        listContentLeft: Math.round(rect.left + parseFloat(style.paddingLeft)),
        listWidth: rect.width,
        viewportWidth: window.innerWidth,
        items,
      };
    });
  }
}

/** Distinct left x values of the item boxes, ascending. */
export function distinctLefts(layout: ListLayout): number[] {
  return [...new Set(layout.items.map((i) => i.left))].sort((a, b) => a - b);
}

/** True when, read column by column (left x, then top), the items come in DOM order. */
export function columnOrderMatchesDom(layout: ListLayout): boolean {
  const sorted = layout.items
    .map((item, index) => ({ ...item, index }))
    .sort((a, b) => a.left - b.left || a.top - b.top);
  return sorted.every((item, i) => item.index === i);
}

/** True when every item's top is greater than the previous item's top, in DOM order. */
export function topsIncrease(items: ItemBox[]): boolean {
  return items.every((item, i) => i === 0 || item.top > items[i - 1].top);
}
