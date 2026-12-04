import { afterEach, describe, expect, it, mock } from "bun:test"
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { RegisterForm } from "../src/components/RegisterForm"

afterEach(cleanup)

function registerForm(overrides: Partial<Parameters<typeof RegisterForm>[0]> = {}) {
  return (
    <RegisterForm
      username=""
      email=""
      password=""
      country="PT"
      accountType="BUYER"
      clubName=""
      clubSlug=""
      onUsernameChange={mock()}
      onEmailChange={mock()}
      onPasswordChange={mock()}
      onCountryChange={mock()}
      onAccountTypeChange={mock()}
      onClubNameChange={mock()}
      onClubSlugChange={mock()}
      onSubmit={mock()}
      loading={false}
      error={null}
      successMessage={null}
      {...overrides}
    />
  )
}

describe("RegisterForm account type", () => {
  it("lets the user choose the club / seller account type", async () => {
    const user = userEvent.setup()
    const onAccountTypeChange = mock()
    render(registerForm({ onAccountTypeChange }))

    await user.click(screen.getByRole("button", { name: "Club / Seller" }))

    expect(onAccountTypeChange).toHaveBeenCalledWith("CLUB")
  })

  it("shows the club details on a background that works in dark mode", () => {
    render(registerForm({ accountType: "CLUB" }))

    expect(screen.getByText("Club Details (Will be pending approval)")).toBeInTheDocument()
    const panel = screen.getByText("Club Details (Will be pending approval)").parentElement!

    expect(panel.className).toContain("bg-surface")
    expect(panel.className).not.toContain("bg-gray-50")
  })
})
