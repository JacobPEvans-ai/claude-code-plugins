---
name: infrastructure-standards
description: Use when editing Proxmox/Terraform/Ansible inventory — VMID/IP assignment ranges and the Terraform-to-Ansible inventory contract.
---

# Infrastructure Standards

For general IaC principles, the deployment pipeline diagram, dev-shell templates,
and the SOPS-vs-Doppler decision tree, see
[docs.jacobpevans.com/infrastructure](https://docs.jacobpevans.com/infrastructure)
and the `config-secrets` / `secrets-policy` org rules. This skill carries the
operational tables an agent needs at edit time without leaving the editor.

## VMID & IP Addressing

Read the ranges on
[docs.jacobpevans.com/infrastructure/vmid-network-tiers](https://docs.jacobpevans.com/infrastructure/vmid-network-tiers)
before assigning a number. Never assign one from memory or by continuing a list.

## Terraform Inventory Contract

Terraform outputs feed Ansible dynamic inventory:

```json
{
  "splunk": {
    "hosts": ["192.0.2.10"],
    "vars": { "ansible_port": 22, "ansible_user": "ansible" }
  }
}
```

**Contract rules**:

- Terraform owns IP assignment (derived from VMID) and port assignment
- Ansible consumes but never overrides these values
- Changes to IPs/ports must originate in tofu-proxmox
- OpenTofu changes land before the Ansible changes that read them; a failed OpenTofu stage stops the rest, a failed
  Ansible repository stops only itself
- Plan and check only what the change touches: `-target` for its modules, `--limit` for its hosts
- Never write or copy the inventory by hand: that bypasses the schema gate and creates drift. Publish it with an apply
