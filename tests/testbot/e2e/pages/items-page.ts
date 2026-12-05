import type { Locator, Page } from "@playwright/test";

/** The Items page (/items). */
export class ItemsPage {
  readonly levelOneHeadings: Locator;
  readonly heading: Locator;
  readonly userStatus: Locator;
  readonly newItem: Locator;
  readonly addItem: Locator;
  readonly itemError: Locator;
  readonly items: Locator;

  constructor(readonly page: Page) {
    this.levelOneHeadings = page.getByRole("heading", { level: 1 });
    this.heading = page.getByTestId("items-heading");
    this.userStatus = page.getByTestId("user-status");
    this.newItem = page.getByLabel("New item");
    this.addItem = page.getByRole("button", { name: "Add item" });
    this.itemError = page.getByTestId("item-error");
    this.items = page.getByTestId("item");
  }

  async goto(): Promise<void> {
    await this.page.goto("/items");
  }

  itemNamed(name: string): Locator {
    return this.items.filter({ hasText: name });
  }
}
